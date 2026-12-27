import { fail } from "./fail.js";
import { ordered } from "./key-order.js";
import { isRecord, isTree, parseJson } from "./parse-json.js";

// Reads YAML 1.2 with the core schema: no and yes are text, not booleans.
// Not supported: keys that are lists or maps ("? "), and tags other than the basic !!str, !!int...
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
const KNOWN_TAG = /^!!(?:str|int|float|bool|null|map|seq)$/;
// The characters that mean something at the start of a value, and those that do so inside [] and {}.
const SPECIAL = "-?:,[]{}#&*!|>'\"%@`";
const FLOW = ",[]{}";
const MAX_VALUES = 1e6;

const isSpace = (character) => character === " " || character === "\t";
const isEnd = (character) => character === undefined || character === "\n" || isSpace(character);
const isQuote = (character) => character === "'" || character === '"';

// One line break in the middle of a text is a space, and each one more is a line break.
const foldBreaks = (breaks) => (breaks > 1 ? "\n".repeat(breaks - 1) : " ");

// What goes between two lines of a block, with `blank` empty lines between them.
function blockBreaks(blank, isFirst, keepsBreaks) {
  if (keepsBreaks) return "\n".repeat(blank + (isFirst ? 0 : 1));
  if (blank) return "\n".repeat(blank);
  return isFirst ? "" : " ";
}

// A map while it is read. The keys written in the map itself win over the ones that "<<" merges.
const newMap = () => ({ own: new Map(), merged: [] });

function finishMap({ own, merged }) {
  if (!merged.length) return ordered(own);
  const before = [...merged].reverse().flatMap(Object.entries);
  return ordered(new Map([...before, ...own]));
}

// JSON does not take "+1", "007", ".5" nor "1."
const toJsonNumber = (text) =>
  text
    .replace(/^\+/, "")
    .replace(/^(-?)0+(?=\d)/, "$1")
    .replace(/^(-?)\./, "$10.")
    .replace(/\.(?!\d)/, "");

// The value of a text without quotes.

function resolve(text) {
  if (/^(?:|~|null|Null|NULL)$/.test(text)) return null;
  if (/^(?:true|True|TRUE)$/.test(text)) return true;
  if (/^(?:false|False|FALSE)$/.test(text)) return false;
  if (/^0o[0-7]+$|^0x[\da-f]+$/i.test(text)) return parseJson(String(BigInt(text)));
  if (/^[-+]?(?:\.\d+|\d+(?:\.\d*)?)(?:e[-+]?\d+)?$/i.test(text)) return parseJson(toJsonNumber(text));
  if (/^(?:[-+]?\.inf|\.nan)$/i.test(text)) {
    throw fail(`JSON has no way to write ${text}.`, `JSON no tiene forma de escribir ${text}.`);
  }
  return text;
}

const resolveTagged = (value, tag) => (tag === "!!str" ? value : resolve(value));

// Returns a list with the value of each document.
export function parseYaml(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?|(?<!\n)$/g, "\n");
  let at = 0;
  let count = 0;
  let anchors = new Map();

  const columnOf = (place) => place - (text.lastIndexOf("\n", place - 1) + 1);
  const wrongAt = (place, en, es) => {
    const line = text.slice(0, place).split("\n").length;
    return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`);
  };
  const wrong = (en, es) => wrongAt(at, en, es);
  const wrongIndent = () =>
    wrong("the indentation does not match the lines above.", "la sangría no coincide con las líneas de arriba.");
  const addToCount = (amount) => {
    count += amount;
    if (count > MAX_VALUES) throw wrong("the document has too many values.", "el documento tiene demasiados valores.");
  };

  // Whether there is a --- or ... here, between two documents.
  const isMarker = (place = at) =>
    (place === 0 || text[place - 1] === "\n") &&
    /^(?:---|\.\.\.)$/.test(text.slice(place, place + 3)) &&
    isEnd(text[place + 3]);
  // Whether there is a "- " of a list here.
  const isDash = () => text[at] === "-" && isEnd(text[at + 1]);
  const refuseComplexKey = () => {
    if (text[at] !== "?" || !isEnd(text[at + 1])) return;
    throw wrong('keys with "? " are not supported.', 'las claves con "? " no se admiten.');
  };

  // Moves to the next token, over spaces, line breaks and comments. Returns whether a tab indents it.
  function skip() {
    let isLineStart = at === 0 || text[at - 1] === "\n";
    let hasTab = false;
    for (;;) {
      const character = text[at];
      if (character === "\n") {
        at++;
        isLineStart = true;
        hasTab = false;
      } else if (isSpace(character)) {
        hasTab ||= character === "\t" && isLineStart;
        isLineStart = false;
        at++;
      } else if (character === "#" && (at === 0 || isEnd(text[at - 1]))) {
        skipLine();
      } else {
        return hasTab && character !== undefined;
      }
    }
  }
  function skipLine() {
    const end = text.indexOf("\n", at);
    at = end < 0 ? text.length : end;
  }
  const next = () => {
    if (skip()) throw wrong("tabs cannot be used to indent.", "no se puede sangrar con tabuladores.");
  };
  // After a value, only a comment can follow on the same line.
  function endLine() {
    const start = at;
    while (isSpace(text[at])) at++;
    if (at >= text.length || text[at] === "\n" || (text[at] === "#" && at > start)) return;
    throw wrong(
      `unexpected text: ${text.slice(at, at + 20).split("\n")[0]}`,
      `texto inesperado: ${text.slice(at, at + 20).split("\n")[0]}`,
    );
  }

  // Whether a text without quotes can start here.
  const isPlainStart = (place, inFlow) => {
    const character = text[place];
    const next = text[place + 1];
    if (isEnd(character)) return false;
    if (!SPECIAL.includes(character)) return true;
    return "-?:".includes(character) && !isEnd(next) && !(inFlow && FLOW.includes(next));
  };

  // The end of a plain text on this line, without the spaces after it.
  function plainEnd(start, inFlow) {
    let end = start;
    for (let i = start; i < text.length && text[i] !== "\n"; i++) {
      const character = text[i];
      const next = text[i + 1];
      if (character === ":" && (isEnd(next) || (inFlow && FLOW.includes(next)))) break;
      if (character === "#" && isSpace(text[i - 1])) break;
      if (inFlow && FLOW.includes(character)) break;
      if (!isSpace(character)) end = i + 1;
    }
    return end;
  }

  // Where a plain text goes on in the next lines, which it does while they are indented.
  function nextPlainLine(parent, inFlow) {
    let start = at;
    let breaks = 0;
    while (isSpace(text[start]) || text[start] === "\n") {
      if (text[start] === "\n") breaks++;
      start++;
    }
    const isOver = !breaks || start >= text.length || text[start] === "#" || columnOf(start) <= parent;
    if (isOver || isMarker(start)) return;
    if (inFlow && (FLOW.includes(text[start]) || (text[start] === ":" && !isPlainStart(start, inFlow)))) return;
    return { start, breaks };
  }

  function plain(parent, inFlow) {
    if (!isPlainStart(at, inFlow)) {
      throw wrong(
        `a value cannot start with ${text[at] ?? "nothing"}. Put it in quotes.`,
        `un valor no puede empezar por ${text[at] ?? "nada"}. Ponlo entre comillas.`,
      );
    }
    const start = at;
    at = plainEnd(at, inFlow);
    let value = text.slice(start, at);
    for (;;) {
      const line = nextPlainLine(parent, inFlow);
      if (!line) return value;
      const end = plainEnd(line.start, inFlow);
      if (!inFlow && /^[ \t]*:(?:\s|$)/.test(text.slice(end, text.indexOf("\n", end) + 1))) {
        throw wrongAt(
          line.start,
          "this key is not aligned with the others.",
          "esta clave no está alineada con las demás.",
        );
      }
      if (end === line.start) return value;
      value += foldBreaks(line.breaks) + text.slice(line.start, end);
      at = end;
    }
  }

  function quoted() {
    const start = at;
    const quote = text[at++];
    const unclosed = () => wrongAt(start, "a quote never closes.", "hay unas comillas sin cerrar.");
    // Moves over spaces and line breaks. Returns how many breaks there were.
    const skipBreaks = () => {
      let breaks = 0;
      while (isSpace(text[at]) || text[at] === "\n") {
        if (text[at] === "\n") {
          breaks++;
          if (isMarker(at + 1)) throw unclosed();
        }
        at++;
      }
      return breaks;
    };
    const escaped = () => {
      const next = text[at + 1] ?? "";
      if (next === "\n") {
        at++;
        return "\n".repeat(skipBreaks() - 1);
      }
      const [written, ...digits] = UNICODE_ESCAPE.exec(text.slice(at, at + 10)) || [];
      const code = parseInt(digits.find(Boolean), 16);
      if (code <= LAST_CHARACTER) {
        at += written.length;
        return String.fromCodePoint(code);
      }
      if (!Object.hasOwn(ESCAPES, next)) {
        throw wrong(`\\${next} is not a valid escape.`, `\\${next} no es un escape válido.`);
      }
      at += 2;
      return ESCAPES[next];
    };

    let value = "";
    while (at < text.length) {
      const character = text[at];
      if (character === quote && quote === "'" && text[at + 1] === "'") {
        value += "'";
        at += 2;
      } else if (character === quote) {
        at++;
        return value;
      } else if (isSpace(character) || character === "\n") {
        const from = at;
        const breaks = skipBreaks();
        value += breaks ? foldBreaks(breaks) : text.slice(from, at);
      } else if (character === "\\" && quote === '"') {
        value += escaped();
      } else {
        value += character;
        at++;
      }
    }
    throw unclosed();
  }

  // A text after "|", which keeps its line breaks, or after ">", which folds them.
  function block(parent) {
    const isFolded = text[at] === ">";
    // The head can say the indentation and, with + or -, what to do with the last line breaks.
    const [head] = /^[|>](?:[1-9][-+]?|[-+][1-9]?)?/.exec(text.slice(at, at + 3));
    const [size] = /\d/.exec(head) || [];
    const [ending] = /[-+]/.exec(head) || [];
    at += head.length;
    endLine();
    at = text.indexOf("\n", at) + 1;

    let indent = size && Math.max(parent, 0) + Number(size);
    let value = "";
    let blank = 0;
    let widestBlank = 0;
    let isFirst = true;
    let wasDeeper = false;
    while (at < text.length) {
      const end = text.indexOf("\n", at);
      let spaces = 0;
      while (text[at + spaces] === " " && (indent === undefined || spaces < indent)) spaces++;
      if (at + spaces === end) {
        widestBlank = Math.max(widestBlank, spaces);
        blank++;
        at = end + 1;
        continue;
      }
      if (spaces <= parent || isMarker()) break;
      if (indent === undefined && widestBlank > spaces) {
        throw wrong(
          "the blank lines above have more spaces than this one.",
          "las líneas en blanco de arriba tienen más espacios que esta.",
        );
      }
      indent ??= spaces;
      if (spaces < indent) break;
      const line = text.slice(at + indent, end);
      // The lines with more indentation are not folded.
      const isDeeper = isSpace(line[0]);
      value += blockBreaks(blank, isFirst, !isFolded || isDeeper || wasDeeper) + line;
      wasDeeper = isDeeper;
      isFirst = false;
      blank = 0;
      at = end + 1;
    }
    if (ending === "+") value += "\n".repeat(blank + (isFirst ? 0 : 1));
    else if (ending !== "-" && !isFirst) value += "\n";
    at--; // The callers expect to be at the end of a line.
    return value;
  }

  const name = () => {
    const found = /^[^\s,[\]{}]+/.exec(text.slice(at + 1, at + 200))?.[0];
    if (!found) throw wrong("a name is missing after & or *.", "falta un nombre después de & o *.");
    at += found.length + 1;
    return found;
  };
  function alias() {
    const start = at;
    const key = name();
    if (!anchors.has(key)) throw wrongAt(start, `*${key} is not defined before.`, `*${key} no está definido antes.`);
    const { value, size } = anchors.get(key);
    addToCount(size);
    return value;
  }
  // Reads &anchor and !!tag. Returns a function that applies them to the value.
  function properties() {
    let anchor;
    let tag;
    const before = count;
    while (text[at] === "&" || text[at] === "!") {
      if (text[at] === "&") {
        anchor = name();
      } else {
        tag = /^!\S*/.exec(text.slice(at, at + 200))[0];
        if (!KNOWN_TAG.test(tag)) {
          throw wrong(`JSON has nothing like the tag ${tag}.`, `JSON no tiene nada como la etiqueta ${tag}.`);
        }
        at += tag.length;
      }
      while (isSpace(text[at])) at++;
    }
    return {
      tag,
      done: (value) => {
        if (anchor) anchors.set(anchor, { value, size: count - before + 1 });
        return value;
      },
    };
  }
  // In quotes, or with !!str, "<<" is a normal key.
  function put(map, { key, value, isLiteral }) {
    const values = Array.isArray(value) ? value : [value];
    if (key === "<<" && !isLiteral && values.length && values.every(isRecord)) {
      map.merged.push(...values);
      return;
    }
    if (map.own.has(key)) throw wrong(`the key "${key}" appears twice.`, `la clave "${key}" está repetida.`);
    map.own.set(key, value);
  }

  // A value inside [] or {}, or one of these.
  function flow() {
    addToCount(1);
    const start = at;
    const { tag, done } = properties();
    const hasProperties = at > start;
    skip();
    if (text[at] === "*") return alias();
    if (isQuote(text[at])) return done(quoted());
    if (text[at] === "[" || text[at] === "{") return done(collection());
    const isEmpty = hasProperties && !isPlainStart(at, true);
    return done(resolveTagged(isEmpty ? "" : plain(-1, true), tag));
  }

  function collection() {
    const start = at;
    const open = text[at++];
    const close = open === "[" ? "]" : "}";
    const list = [];
    const map = newMap();
    for (;;) {
      skip();
      if (at >= text.length || isMarker()) {
        throw wrongAt(start, `${open} never closes.`, `${open} no se cierra.`);
      }
      if (text[at] === close) {
        at++;
        return open === "[" ? list : finishMap(map);
      }
      const entry = flowEntry(open === "[");
      if (open === "{") {
        put(map, entry);
      } else if (entry.isPair) {
        const single = newMap();
        put(single, entry);
        list.push(finishMap(single));
      } else {
        list.push(entry.alone);
      }
      skip();
      if (text[at] === ",") {
        at++;
      } else if (at < text.length && text[at] !== close) {
        throw wrong(`a comma or ${close} is missing.`, `falta una coma o ${close}.`);
      }
    }
  }

  // "key: value", or something alone, which is a value in a list and a key without value in a map.
  function flowEntry(inList) {
    refuseComplexKey();
    const start = at;
    const isJson = isQuote(text[at]) || text[at] === "[" || text[at] === "{";
    const alone = text[at] === ":" && !isPlainStart(at, true) ? null : flow();
    const written = text.slice(start, at);
    const isLiteral = isJson || /^\*|!!str\s/.test(written);
    // As it was written: in {1.0: a} the key is "1.0".
    const source = isJson ? alone : written.replace(/^(?:[&!]\S*\s+)+/, "");
    const key = isJson || !/^\*|\n/.test(source) ? source : String(alone);
    skip();
    const hasColon = text[at] === ":" && (isJson || isEnd(text[at + 1]) || FLOW.includes(text[at + 1]));
    const isPair = hasColon && !(inList && text.slice(start, at).includes("\n"));
    if (!isPair) return { isPair, alone, key, value: null, isLiteral };

    at++;
    skip();
    if (isTree(alone)) throw wrong("a key cannot be a list or a map.", "una clave no puede ser una lista ni un mapa.");
    const isEmpty = at < text.length && ",]}".includes(text[at]);
    return { isPair, key, value: isEmpty ? null : flow(), isLiteral };
  }

  // Reads "key:" if there is one here. Otherwise stays in place and returns undefined.
  function blockKey() {
    const start = at;
    const { tag, done } = properties();
    const isLiteral = tag === "!!str" || isQuote(text[at]) || text[at] === "*";
    const key = keyText();
    while (key !== undefined && isSpace(text[at])) at++;
    if (key === undefined || text[at] !== ":" || !isEnd(text[at + 1])) {
      at = start;
      return undefined;
    }
    at++;
    return { key: done(key), isLiteral };
  }
  function keyText() {
    const start = at;
    if (isQuote(text[at])) {
      try {
        const key = quoted();
        return text.slice(start, at).includes("\n") ? undefined : key;
      } catch {
        return undefined;
      }
    }
    if (text[at] === "*") {
      const isKey = /^\*[^\s,[\]{}]+[ \t]+:(?:\s|$)/.test(text.slice(at, at + 200));
      return isKey ? String(alias()) : undefined;
    }
    if (!isPlainStart(at)) return undefined;
    at = plainEnd(at);
    return text.slice(start, at);
  }

  // The map that starts here, if there is one.
  function mapHere() {
    const start = at;
    const column = columnOf(at);
    if (!blockKey()) return undefined;
    at = start;
    return blockMap(column);
  }

  // What comes after "key: " on the same line cannot be a list or another key.
  function refuseNested() {
    if (isDash()) {
      throw wrong("a list has to start on its own line.", "una lista tiene que empezar en su propia línea.");
    }
    const start = at;
    const hasProperties = text[at] === "&" || text[at] === "!";
    if (hasProperties || !blockKey()) return;
    throw wrongAt(
      start,
      'there is a second ": " on this line. Put the value in quotes.',
      'hay un segundo ": " en esta línea. Pon el valor entre comillas.',
    );
  }

  // A value after "key:" or "- ". `parent` is the column of that key or dash.
  function value(parent, isAfterKey) {
    addToCount(1);
    const start = at;
    next();
    let isInline = !text.slice(start, at).includes("\n") && at > 0 && parent >= 0;
    // After a line break, what follows has to be indented more. A list in a map can stay at the same column.
    const isInside = () => {
      if (at >= text.length || isMarker()) return false;
      const column = columnOf(at);
      return isInline || column > parent || (isAfterKey && column === parent && isDash());
    };
    if (!isInside()) return null;
    if (isInline && isAfterKey) {
      refuseNested();
    } else {
      const map = mapHere();
      if (map) return map;
    }

    // An anchor or a tag can be on its own line, before the value.
    let { tag, done } = properties();
    while (text[at] === "\n" || text[at] === "#") {
      const lineEnd = at;
      next();
      isInline = false;
      if (!isInside()) {
        at = lineEnd;
        return done(resolveTagged("", tag));
      }
      const map = mapHere();
      if (map) return done(map);
      const more = properties();
      const before = done;
      tag ??= more.tag;
      done = (found) => before(more.done(found));
    }
    return done(content(parent, tag));
  }

  function content(parent, tag) {
    if (isDash()) return blockList(columnOf(at));
    refuseComplexKey();
    const first = text[at];
    if (first === "|" || first === ">") return block(parent);
    let found;
    if (first === "*") {
      found = alias();
    } else if (isQuote(first)) {
      found = tag ? resolveTagged(quoted(), tag) : quoted();
    } else if (first === "[" || first === "{") {
      found = flow();
    } else {
      found = resolveTagged(plain(parent, false), tag);
    }
    endLine();
    return found;
  }

  // Whether another item starts at this column.
  function hasMore(column) {
    next();
    if (at >= text.length || isMarker() || columnOf(at) < column) return false;
    if (columnOf(at) > column) throw wrongIndent();
    return true;
  }

  function blockList(column) {
    const list = [];
    do {
      if (!isDash()) break;
      at++;
      list.push(value(column, false));
    } while (hasMore(column));
    return list;
  }

  function blockMap(column) {
    const map = newMap();
    do {
      if (isDash()) {
        throw wrong(
          "a list item cannot be here, among the keys of a map.",
          "aquí no puede ir un elemento de lista, entre las claves de un mapa.",
        );
      }
      refuseComplexKey();
      const start = at;
      const found = blockKey();
      if (!found) throw wrong('a key followed by ": " was expected.', 'se esperaba una clave seguida de ": ".');
      const colon = at;
      const entry = { ...found, value: value(column, true) };
      const end = Math.max(at, colon);
      at = start; // For the line of the error, if the key is repeated.
      put(map, entry);
      at = end;
    } while (hasMore(column));
    return finishMap(map);
  }

  // Lines such as "%YAML 1.2", before ---. Returns whether there are any.
  function directives() {
    skip();
    let hasSome = false;
    while (text[at] === "%" && columnOf(at) === 0) {
      hasSome = true;
      skipLine();
      skip();
    }
    return hasSome;
  }

  const documents = [];
  for (;;) {
    const hasDirectives = directives();
    const isOpen = isMarker() && text[at] === "-";
    if (!isOpen && hasDirectives && (at >= text.length || !isMarker())) {
      throw wrong("--- is missing.", "falta ---.");
    }
    if (!isOpen && at >= text.length) return documents;
    if (!isOpen && isMarker()) {
      at += 3;
      endLine();
      continue;
    }
    if (isOpen) at += 3;
    anchors = new Map();
    documents.push(value(-1, false));
    skip();
    if (at < text.length && !isMarker()) throw wrongIndent();
    if (text[at] === ".") {
      at += 3;
      endLine();
    }
  }
}
