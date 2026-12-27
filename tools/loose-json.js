import { fail } from "./fail.js";
import { noteRepeated, toLines } from "./json-repeated.js";
import { parseJson } from "./parse-json.js";

const WORDS = {
  true: "true",
  false: "false",
  null: "null",
  undefined: "null",
  True: "true",
  False: "false",
  None: "null",
};

const ESCAPES = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", 0: "\0" };

const SPACE_OR_COMMENT = /[\s\uFEFF]+|\/\/[^\n]*|#[^\n]*/y;
const NAME = /[\p{ID_Start}$_][\p{ID_Continue}$]*/uy;
const KEY = /[\p{ID_Start}$_][\p{ID_Continue}$]*|\d+/uy;
const NUMBER = /[-+]?(?:0x[0-9a-f]+|(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)n?(?![\w.])/iy;
const CODE = /\\(?:u\{[0-9a-fA-F]{1,6}\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|U[0-9a-fA-F]{8})/y; // \U is from Python.
// What goes inside each kind of quotes without a special meaning.
const PLAIN = {
  "'": /[^'\\\n]+/y,
  '"': /[^"\\\n]+/y,
  "`": /[^`\\$]+/y,
  "“": /[^“”\\\n]+/y,
  "‘": /[^‘’\\\n]+/y,
  "«": /[^«»\\\n]+/y,
};
// Word turns straight quotes into these, and some languages open with the one that closes in others.
const OPEN = { "”": "“", "„": "“", "’": "‘", "‚": "‘" };
const CLOSE = { "“": "“”", "‘": "‘’", "«": "»" };

// Writes a number as JSON does. Returns null for one such as 010, which each language reads in its own way.
function writeNumber(text) {
  const plain = text.replace(/^\+|n$/g, "");
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(plain)) return plain;
  if (/x/i.test(plain)) return `${plain.startsWith("-") ? "-" : ""}${BigInt(plain.replace("-", ""))}`;
  if (/^-?0\d/.test(plain)) return null;
  // .5 needs a zero, and 5. has no use for its point.
  return plain.replace(/^(-?)\./, "$10.").replace(/\.(?!\d)/, "");
}

const isQuote = (character) => character in PLAIN || character in OPEN;

// Reads JSON5, JavaScript object literals and Python dictionaries, and writes strict JSON. Also returns the keys that an
// object has more than once.
function convert(text) {
  let at = 0;
  const repeated = [];

  function wrong() {
    if (at >= text.length) return fail("The text ends too soon.", "El texto termina antes de tiempo.");
    const before = text.slice(0, at).split("\n");
    const where = `${before.length}:${before.at(-1).length + 1}`;
    const seen = text.slice(at, at + 12).split("\n")[0];
    return fail(
      `Cannot read this at ${where} (line:column): ${seen}`,
      `No se entiende esto en ${where} (línea:columna): ${seen}`,
    );
  }

  // Moves past what the pattern finds here, and returns it.
  function take(pattern) {
    pattern.lastIndex = at;
    const [found] = pattern.exec(text) || [];
    if (found) at += found.length;
    return found;
  }

  function takeLongComment() {
    if (!text.startsWith("/*", at)) return false;
    const end = text.indexOf("*/", at + 2);
    if (end < 0) throw wrong();
    at = end + 2;
    return true;
  }

  function skipBlank() {
    while (take(SPACE_OR_COMMENT) || takeLongComment());
  }

  function readEscape() {
    const code = take(CODE);
    if (code) {
      const number = parseInt(code.replace(/[^0-9a-f]/gi, ""), 16);
      if (number > 0x10ffff) throw wrong();
      const isWhole = code[1] === "U" || code[2] === "{";
      return isWhole ? String.fromCodePoint(number) : String.fromCharCode(number);
    }
    if (/[ux1-9]/.test(text[at + 1] ?? "u")) throw wrong();
    const escaped = take(/\\(?:\r\n|[^])/y).slice(1);
    // A \ at the end of a line joins it with the next one.
    if (/[\r\n\u2028\u2029]/.test(escaped)) return "";
    return ESCAPES[escaped] ?? escaped;
  }

  function readString() {
    const quote = OPEN[text[at]] ?? text[at];
    const start = at;
    at++;
    let value = "";
    for (;;) {
      value += take(PLAIN[quote]) || "";
      const next = text[at];
      if (next === undefined) {
        at = start;
        throw fail("A quote never closes.", "Hay unas comillas sin cerrar.");
      }
      if ((CLOSE[quote] ?? quote).includes(next)) {
        at++;
        return value;
      }
      if (next === "\\") {
        value += readEscape();
      } else if (next === "$" && text[at + 1] !== "{") {
        value += next;
        at++;
      } else {
        throw wrong();
      }
    }
  }

  // Reads what goes between brackets, separated by commas. There can be one more comma at the end.
  function readList(close, readItem) {
    const items = [];
    at++;
    for (;;) {
      skipBlank();
      if (take(close)) return items.join(",");
      items.push(readItem());
      skipBlank();
      if (take(/,/y)) continue;
      if (take(close)) return items.join(",");
      throw wrong();
    }
  }

  function readMember(keys) {
    const start = at;
    const name = isQuote(text[at]) ? readString() : take(KEY);
    if (name === undefined) throw wrong();
    if (keys.has(name)) repeated.push({ key: name, at: start });
    keys.add(name);
    skipBlank();
    if (!take(/:/y)) throw wrong();
    return `${JSON.stringify(name)}:${readValue()}`;
  }

  function readObject() {
    const keys = new Set();
    return `{${readList(/\}/y, () => readMember(keys))}}`;
  }

  function readWord() {
    const start = at;
    const word = take(NAME);
    if (word && Object.hasOwn(WORDS, word)) return WORDS[word];
    at = start;
    if (word === "NaN" || word === "Infinity") {
      throw fail(`JSON has no way to write ${word}.`, `JSON no tiene forma de escribir ${word}.`);
    }
    throw wrong();
  }

  function readValue() {
    skipBlank();
    const start = at;
    const first = text[at];
    if (first === "{") return readObject();
    if (first === "[") return `[${readList(/\]/y, readValue)}]`;
    if (first === "(") return `[${readList(/\)/y, readValue)}]`; // A Python tuple.
    if (isQuote(first)) return JSON.stringify(readString());
    const number = take(NUMBER);
    if (!number) return readWord();
    const written = writeNumber(number);
    if (written !== null) return written;
    at = start;
    throw wrong();
  }

  const json = readValue();
  skipBlank();
  take(/;/y);
  skipBlank();
  if (at < text.length) throw wrong();
  return { json, repeated: toLines(text, repeated) };
}

export default {
  name: { en: "Fix JSON", es: "Arreglar JSON" },
  about: {
    en: "Turn JSON5, JavaScript objects or Python dictionaries into strict JSON",
    es: "Convierte JSON5, objetos de JavaScript o diccionarios de Python en JSON estricto",
  },
  category: "data",
  file: "data.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Almost JSON", es: "Casi JSON" },
      example:
        "{\n  // Comments, single quotes and loose commas\n  name: 'Ada',\n  tags: ['math', 'code',],\n  " +
        "active: True,\n}",
    },
  ],

  run({ text }, lang) {
    const { json, repeated } = convert(text);
    const value = JSON.stringify(parseJson(json), null, 2);
    const notes = noteRepeated(repeated, lang);
    return notes.length ? [{ label: { en: "JSON", es: "JSON" }, value, file: "data.json" }, ...notes] : value;
  },
};
