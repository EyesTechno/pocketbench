// Splits commands in words as a POSIX shell does.
import { fail } from "./fail.js";

// What goes after a backslash inside $'...'. \x and octal are bytes, so an ñ may take two of them.
const LETTER = {
  a: "\x07",
  b: "\b",
  e: "\x1b",
  E: "\x1b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
  "\\": "\\",
  "'": "'",
  '"': '"',
  "?": "?",
};

// Word changes quotes and dashes: “a”, ‘a’, –d and –name.
const CURLY_QUOTES = { "“": "”", "‘": "’" };
const LONG_DASH = /[–—]/;

const LAST_CHARACTER = 0x10ffff;
const DELETE = "\x7f";
// One or more bytes (\x41 or \101), \u00e9, \U0001f600, \cA for Control+A or a backslash and any other character.
const ANSI_ESCAPE =
  /((?:\\x[\da-fA-F]{1,2}|\\[0-7]{1,3})+)|\\u([\da-fA-F]{1,4})|\\U([\da-fA-F]{1,8})|\\c([?-_a-z])|\\([^])/g;

function decodeBytes(escapes) {
  const codes = escapes.match(/x[\da-fA-F]+|[0-7]+/g);
  const bytes = codes.map((code) => (code[0] === "x" ? parseInt(code.slice(1), 16) : parseInt(code, 8)));
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

const withControl = (key) => (key === "?" ? DELETE : String.fromCharCode(key.charCodeAt(0) & 0x1f));

function decodeAnsi(raw) {
  const text = raw.replace(ANSI_ESCAPE, (all, bytes, unit, point, key, letter) => {
    if (bytes) return decodeBytes(bytes);
    if (unit) return String.fromCharCode(parseInt(unit, 16));
    if (key) return withControl(key);
    if (!point) return LETTER[letter] ?? all;
    const code = parseInt(point, 16);
    return code > LAST_CHARACTER ? "\ufffd" : String.fromCodePoint(code);
  });
  // For a shell, a text ends at its first \0.
  return text.split("\0", 1)[0];
}

// What a shell would change for something else: `date`, ${NAME:-value} or $NAME. For $(date) there is endOfCommand.
const VARIABLE = /`[^`]*`|\$(?:\{[^}]*\}|\w+|[@*#?!-])/y;

// Where the '...' that starts here ends.
function endOfText(text, start) {
  const end = text.indexOf("'", start + 1);
  return end < 0 ? text.length : end;
}

// Where the $(...) that starts here ends. It can have quotes, parentheses and others inside: $(cat "$(ls)").
function endOfCommand(text, start) {
  const closings = [];
  let at = start + 1;
  do {
    const character = text[at];
    const isInQuotes = closings.at(-1) === '"';
    if (character === "\\") at++;
    else if (character === closings.at(-1)) closings.pop();
    else if (character === '"') closings.push('"');
    else if (character === "(" && (!isInQuotes || text[at - 1] === "$")) closings.push(")");
    else if (character === "'" && !isInQuotes) at = endOfText(text, at);
    at++;
  } while (closings.length && at < text.length);
  if (closings.length) throw fail("There is a $( that never closes.", "Hay un $( que no se cierra.");
  return at;
}

function variableAt(text, at) {
  if (text.startsWith("$(", at)) return text.slice(at, endOfCommand(text, at));
  VARIABLE.lastIndex = at;
  return VARIABLE.exec(text)?.[0];
}

const same = (text) => text;

class Splitter {
  #text;
  #at = 0;
  #word = null;
  #words = [];
  #commands = [this.#words];
  #options;

  constructor(text, options) {
    this.#text = text;
    this.#options = { literal: same, ...options };
  }

  read() {
    while (this.#at < this.#text.length) this.#next();
    this.#endWord();
    return this.#commands.filter((words) => words.length);
  }

  #next() {
    const { endsAt, onVariable } = this.#options;
    const character = this.#text[this.#at];
    const end = this.#word === null || /[\s;&]/.test(character) ? this.#match(endsAt) : undefined;
    if (end) {
      this.#endWord();
      this.#words = [];
      this.#commands.push(this.#words);
    } else if (character === "\\") {
      if (this.#match(/\\\r?\n/y)) return;
      this.#add(this.#text[this.#at + 1] ?? "");
      this.#at += 2;
    } else if (character === "'") {
      this.#add(this.#quoted(1, false));
    } else if (character in CURLY_QUOTES) {
      this.#add(this.#quoted(1, false, CURLY_QUOTES[character]));
    } else if (this.#word === null && LONG_DASH.test(character)) {
      const isLetter = /^.\w(?:[\s=]|$)/.test(this.#text.slice(this.#at, this.#at + 3));
      this.#add(isLetter ? "-" : "--");
      this.#at++;
    } else if (character === "$" && this.#text[this.#at + 1] === "'") {
      this.#add(decodeAnsi(this.#quoted(2, true)));
    } else if (character === '"') {
      this.#addDouble(this.#quoted(1, true));
    } else if (/\s/.test(character)) {
      this.#endWord();
      this.#at++;
    } else if (/[|;&<>]/.test(character)) {
      throw this.#notAlone(character);
    } else {
      const variable = onVariable && variableAt(this.#text, this.#at);
      if (variable) this.#addRaw(onVariable(variable));
      else this.#add(character);
      this.#at += (variable || character).length;
    }
  }

  // Moves after what a pattern finds here, if it finds something.
  #match(pattern) {
    if (!pattern) return;
    pattern.lastIndex = this.#at;
    const [found] = pattern.exec(this.#text) ?? [];
    if (found) this.#at += found.length;
    return found;
  }

  #notAlone(character) {
    const { name } = this.#options;
    return fail(
      `Leave only the ${name} command: "${character}" is outside quotes.`,
      `Deja solo la orden de ${name}: «${character}» está fuera de las comillas.`,
    );
  }

  #addRaw(text) {
    this.#word = (this.#word ?? "") + text;
  }

  #add(text) {
    this.#addRaw(this.#options.literal(text));
  }

  // Inside "", a backslash only works before these characters, and before a line break it joins the lines.
  #addDouble(raw) {
    const { onVariable, literal } = this.#options;
    this.#addRaw("");
    let at = 0;
    while (at < raw.length) {
      const variable = onVariable && variableAt(raw, at);
      const [escape, escaped] = /^\\(\r?\n|["\\$`])/.exec(raw.slice(at, at + 3)) ?? [];
      if (variable) this.#addRaw(onVariable(variable));
      else if (escape) this.#addRaw(escaped.endsWith("\n") ? "" : literal(escaped));
      else this.#addRaw(literal(raw[at]));
      at += (variable ?? escape ?? raw[at]).length;
    }
  }

  // Returns what there is up to the quote that closes, and moves after it.
  #quoted(length, hasEscapes, quote = this.#text[this.#at + length - 1]) {
    const start = this.#at + length;
    let end = start;
    while (end < this.#text.length && this.#text[end] !== quote) {
      // A command inside "" has its own quotes: "$(cat "a b")".
      if (quote === '"' && this.#text.startsWith("$(", end)) end = endOfCommand(this.#text, end);
      else end += hasEscapes && this.#text[end] === "\\" ? 2 : 1;
    }
    if (end >= this.#text.length) {
      throw fail("There is a quote that never closes.", "Hay unas comillas que no se cierran.");
    }
    this.#at = end + 1;
    return this.#text.slice(start, end);
  }

  #endWord() {
    if (this.#word !== null) this.#words.push(this.#word);
    this.#word = null;
  }
}

// The words of each command. The options can have:
// - name: the command that the message talks about when there is something else.
// - endsAt: a pattern with the flag y for what goes between two commands.
// - onVariable: gives the text for what the shell would change, such as $HOME or $(date).
// - literal: gives the text for what the shell would not change.
export const splitCommands = (text, options) => new Splitter(text, options).read();
