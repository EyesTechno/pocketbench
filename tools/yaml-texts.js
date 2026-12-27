// The three ways to write a text in YAML: plain, in quotes, and in a block after | or >. Each function moves the reader
// over the text and returns what it means.
import { isEnd, isFlowSign, isSpace } from "./yaml-reader.js";

const ESCAPES = {
  0: "\0",
  a: "\x07",
  b: "\b",
  t: "\t",
  "\t": "\t",
  n: "\n",
  v: "\v",
  f: "\f",
  r: "\r",
  e: "\x1b",
  " ": " ",
  '"': '"',
  "/": "/",
  "\\": "\\",
  N: "\x85",
  _: "\xa0",
  L: "\u2028",
  P: "\u2029",
};

// "\x41", "\u00e9" or "\U0001f600"
const UNICODE_ESCAPE = /^\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|U([\da-fA-F]{8}))/;
const LAST_CHARACTER = 0x10ffff;

// The head of a block can say its indentation and, with + or -, what to do with the last line breaks.
const BLOCK_HEAD = /[|>](?:[1-9][-+]?|[-+][1-9]?)?/y;
const COLON_AFTER = /^[ \t]*:(?:\s|$)/;

// One line break in the middle of a text is a space, and each one more is a line break.
const foldBreaks = (breaks) => (breaks > 1 ? "\n".repeat(breaks - 1) : " ");

// The end of a plain text on this line, without the spaces after it.
export function findPlainEnd({ text }, start, inFlow) {
  let end = start;
  for (let i = start; i < text.length && text[i] !== "\n"; i++) {
    const character = text[i];
    const next = text[i + 1];
    if (character === ":" && (isEnd(next) || (inFlow && isFlowSign(next)))) break;
    if (character === "#" && isSpace(text[i - 1])) break;
    if (inFlow && isFlowSign(character)) break;
    if (!isSpace(character)) end = i + 1;
  }
  return end;
}

// Where a plain text goes on in the next lines, which it does while they are indented. Null if it does not.
function findNextPlainLine(reader, parent, inFlow) {
  const { text } = reader;
  let start = reader.at;
  let breaks = 0;
  while (isSpace(text[start]) || text[start] === "\n") {
    if (text[start] === "\n") breaks++;
    start++;
  }
  const isOver = !breaks || start >= text.length || text[start] === "#" || reader.columnOf(start) <= parent;
  if (isOver || reader.isMarker(start)) return null;
  const isSign = isFlowSign(text[start]) || (text[start] === ":" && !reader.isPlainStart(start, inFlow));
  return inFlow && isSign ? null : { start, breaks };
}

function refuseKey(reader, start, end) {
  const rest = reader.text.slice(end, reader.text.indexOf("\n", end) + 1);
  if (!COLON_AFTER.test(rest)) return;
  throw reader.wrongAt(start, "this key is not aligned with the others.", "esta clave no está alineada con las demás.");
}

// `parent` is the column that the next lines have to pass.
export function readPlain(reader, parent, inFlow) {
  if (!reader.isPlainStart(reader.at, inFlow)) {
    throw reader.wrong(
      `a value cannot start with ${reader.character ?? "nothing"}. Put it in quotes.`,
      `un valor no puede empezar por ${reader.character ?? "nada"}. Ponlo entre comillas.`,
    );
  }
  const start = reader.at;
  reader.at = findPlainEnd(reader, start, inFlow);
  let value = reader.since(start);
  let line = findNextPlainLine(reader, parent, inFlow);
  while (line) {
    const end = findPlainEnd(reader, line.start, inFlow);
    if (!inFlow) refuseKey(reader, line.start, end);
    if (end === line.start) break;
    value += foldBreaks(line.breaks) + reader.text.slice(line.start, end);
    reader.at = end;
    line = findNextPlainLine(reader, parent, inFlow);
  }
  return value;
}

// A text in quotes, whose lines are joined as those of a plain one.
class QuotedText {
  constructor(reader) {
    this.reader = reader;
    this.start = reader.at;
    this.quote = reader.character;
  }

  read() {
    const { reader, quote } = this;
    reader.at++;
    let value = "";
    while (!reader.isOver) {
      if (quote === "'" && reader.take("''")) value += "'";
      else if (reader.take(quote)) return value;
      else value += this.#readPart();
    }
    throw this.#unclosed();
  }

  #unclosed() {
    return this.reader.wrongAt(this.start, "a quote never closes.", "hay unas comillas sin cerrar.");
  }

  #readPart() {
    const { reader } = this;
    const { character } = reader;
    if (isSpace(character) || character === "\n") {
      const from = reader.at;
      const breaks = this.#skipBreaks();
      return breaks ? foldBreaks(breaks) : reader.since(from);
    }
    if (character === "\\" && this.quote === '"') return this.#readEscape();
    reader.at++;
    return character;
  }

  // Moves over spaces and line breaks. Returns how many breaks there were.
  #skipBreaks() {
    const { reader } = this;
    let breaks = 0;
    while (isSpace(reader.character) || reader.character === "\n") {
      if (reader.character === "\n") {
        breaks++;
        if (reader.isMarker(reader.at + 1)) throw this.#unclosed();
      }
      reader.at++;
    }
    return breaks;
  }

  #readEscape() {
    const { reader } = this;
    const next = reader.nextCharacter ?? "";
    if (next === "\n") {
      reader.at++;
      return "\n".repeat(this.#skipBreaks() - 1);
    }
    const [written, ...digits] = UNICODE_ESCAPE.exec(reader.text.slice(reader.at, reader.at + 10)) || [];
    const code = parseInt(digits.find(Boolean), 16);
    if (code <= LAST_CHARACTER) {
      reader.at += written.length;
      return String.fromCodePoint(code);
    }
    if (!Object.hasOwn(ESCAPES, next)) {
      throw reader.wrong(`\\${next} is not a valid escape.`, `\\${next} no es un escape válido.`);
    }
    reader.at += 2;
    return ESCAPES[next];
  }
}

export const readQuoted = (reader) => new QuotedText(reader).read();

function countSpaces({ text, at }, most = Infinity) {
  let spaces = 0;
  while (text[at + spaces] === " " && spaces < most) spaces++;
  return spaces;
}

// The lines of a block without their indentation, each one with the number of empty lines before it, and how many empty
// ones there are at the end. Without `size`, the first line says the indentation.
function readBlockLines(reader, parent, size) {
  const { text } = reader;
  const lines = [];
  let indent = size;
  let blank = 0;
  let widestBlank = 0;
  while (!reader.isOver) {
    const end = text.indexOf("\n", reader.at);
    const spaces = countSpaces(reader, indent);
    if (reader.at + spaces === end) {
      widestBlank = Math.max(widestBlank, spaces);
      blank++;
    } else {
      if (spaces <= parent || reader.isMarker()) break;
      if (indent === undefined && widestBlank > spaces) throw wideBlank(reader);
      indent ??= spaces;
      if (spaces < indent) break;
      lines.push({ blank, line: text.slice(reader.at + indent, end) });
      blank = 0;
    }
    reader.at = end + 1;
  }
  return { lines, blank };
}

const wideBlank = (reader) =>
  reader.wrong(
    "the blank lines above have more spaces than this one.",
    "las líneas en blanco de arriba tienen más espacios que esta.",
  );

// What goes between two lines of a block, with `blank` empty lines between them.
function blockBreaks(blank, isFirst, keepsBreaks) {
  if (keepsBreaks) return "\n".repeat(blank + (isFirst ? 0 : 1));
  if (blank) return "\n".repeat(blank);
  return isFirst ? "" : " ";
}

function joinBlockLines(lines, isFolded) {
  let value = "";
  let wasDeeper = false;
  lines.forEach(({ blank, line }, i) => {
    // The lines with more indentation are not folded.
    const isDeeper = isSpace(line[0]);
    value += blockBreaks(blank, i === 0, !isFolded || isDeeper || wasDeeper) + line;
    wasDeeper = isDeeper;
  });
  return value;
}

// The line breaks at the end of a block: all with "+", none with "-", and one without them.
function lastBreaks(ending, hasLines, blank) {
  if (ending === "+") return "\n".repeat(blank + (hasLines ? 1 : 0));
  return ending !== "-" && hasLines ? "\n" : "";
}

// A text after "|", which keeps its line breaks, or after ">", which folds them.
export function readBlock(reader, parent) {
  const [head] = reader.match(BLOCK_HEAD);
  const [size] = /\d/.exec(head) || [];
  const [ending] = /[-+]/.exec(head) || [];
  reader.endLine();
  reader.at = reader.text.indexOf("\n", reader.at) + 1;
  const { lines, blank } = readBlockLines(reader, parent, size && Math.max(parent, 0) + Number(size));
  reader.at--; // The callers expect to be at the end of a line.
  return joinBlockLines(lines, head.startsWith(">")) + lastBreaks(ending, lines.length > 0, blank);
}
