// Reads JSON5, JavaScript object literals and Python dictionaries, and writes strict JSON.
import { fail } from "./fail.js";
import { TextReader } from "./text-reader.js";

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
const LAST_CHARACTER = 0x10ffff;
const ESCAPED = /\\(?:\r\n|[^])/y;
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

const isQuote = (character) => character in PLAIN || character in OPEN;

// Writes a number as JSON does. Returns null for one such as 010, which each language reads in its own way.
function writeNumber(text) {
  const plain = text.replace(/^\+|n$/g, "");
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(plain)) return plain;
  if (/x/i.test(plain)) return `${plain.startsWith("-") ? "-" : ""}${BigInt(plain.replace("-", ""))}`;
  if (/^-?0\d/.test(plain)) return null;
  // .5 needs a zero, and 5. has no use for its point.
  return plain.replace(/^(-?)\./, "$10.").replace(/\.(?!\d)/, "");
}

// Each method reads one thing and, if it is a value, returns it written in JSON.
class LooseJsonReader extends TextReader {
  repeated = []; // The keys that an object has more than once, as { key, at }.

  readDocument() {
    const json = this.readValue();
    this.skipBlank();
    this.take(";");
    this.skipBlank();
    if (!this.isOver) throw this.unknown();
    return json;
  }

  readValue() {
    this.skipBlank();
    if (this.take("{")) return this.readObject();
    if (this.take("[")) return `[${this.readList("]", () => this.readValue())}]`;
    if (this.take("(")) return `[${this.readList(")", () => this.readValue())}]`; // A Python tuple.
    if (isQuote(this.character)) return JSON.stringify(this.readString());
    return this.readNumber() ?? this.readWord();
  }

  readObject() {
    const keys = new Set();
    return `{${this.readList("}", () => this.readMember(keys))}}`;
  }

  readMember(keys) {
    const start = this.at;
    const name = isQuote(this.character) ? this.readString() : this.match(KEY)?.[0];
    if (name === undefined) throw this.unknown();
    if (keys.has(name)) this.repeated.push({ key: name, at: start });
    keys.add(name);
    this.skipBlank();
    if (!this.take(":")) throw this.unknown();
    return `${JSON.stringify(name)}:${this.readValue()}`;
  }

  // Reads what goes between brackets, separated by commas. There can be one more comma at the end.
  readList(close, readItem) {
    const items = [];
    for (;;) {
      this.skipBlank();
      if (this.take(close)) break;
      items.push(readItem());
      this.skipBlank();
      if (this.take(",")) continue;
      if (this.take(close)) break;
      throw this.unknown();
    }
    return items.join(",");
  }

  readString() {
    const quote = OPEN[this.character] ?? this.character;
    const closing = CLOSE[quote] ?? quote;
    this.at++;
    let value = "";
    for (;;) {
      value += this.match(PLAIN[quote])?.[0] ?? "";
      if (this.isOver) throw fail("A quote never closes.", "Hay unas comillas sin cerrar.");
      if (closing.includes(this.character)) break;
      value += this.readSpecial();
    }
    this.at++;
    return value;
  }

  // What has a meaning inside quotes. In `...`, a $ alone does not have it, but ${...} is code.
  readSpecial() {
    if (this.character === "\\") return this.readEscape();
    if (this.text.startsWith("${", this.at) || !this.take("$")) throw this.unknown();
    return "$";
  }

  readEscape() {
    const [code] = this.match(CODE) ?? [];
    if (code) return this.readCode(code);
    if (/[ux1-9]/.test(this.text[this.at + 1] ?? "u")) throw this.unknown();
    const escaped = this.match(ESCAPED)[0].slice(1);
    // A \ at the end of a line joins it with the next one.
    if (/[\r\n\u2028\u2029]/.test(escaped)) return "";
    return ESCAPES[escaped] ?? escaped;
  }

  // The character of \u00e9, \u{1f600}, \xe9 or \U0001f600.
  readCode(code) {
    const number = parseInt(code.replace(/[^0-9a-f]/gi, ""), 16);
    if (number > LAST_CHARACTER) throw this.unknown();
    const isWhole = code[1] === "U" || code[2] === "{";
    return isWhole ? String.fromCodePoint(number) : String.fromCharCode(number);
  }

  // Returns null if there is no number here.
  readNumber() {
    const start = this.at;
    const [number] = this.match(NUMBER) ?? [];
    if (!number) return null;
    const written = writeNumber(number);
    if (written === null) throw this.unknown(start);
    return written;
  }

  readWord() {
    const start = this.at;
    const [word] = this.match(NAME) ?? [];
    if (word && Object.hasOwn(WORDS, word)) return WORDS[word];
    if (word === "NaN" || word === "Infinity") {
      throw fail(`JSON has no way to write ${word}.`, `JSON no tiene forma de escribir ${word}.`);
    }
    throw this.unknown(start);
  }

  skipBlank() {
    while (this.match(SPACE_OR_COMMENT) || this.takeLongComment());
  }

  takeLongComment() {
    if (!this.text.startsWith("/*", this.at)) return false;
    const end = this.text.indexOf("*/", this.at + 2);
    if (end < 0) throw this.unknown();
    this.at = end + 2;
    return true;
  }

  // The error for something that has no meaning where it is.
  unknown(at = this.at) {
    if (at >= this.text.length) return fail("The text ends too soon.", "El texto termina antes de tiempo.");
    const before = this.text.slice(0, at).split("\n");
    const where = `${before.length}:${before.at(-1).length + 1}`;
    const seen = this.text.slice(at, at + 12).split("\n")[0];
    return fail(
      `Cannot read this at ${where} (line:column): ${seen}`,
      `No se entiende esto en ${where} (línea:columna): ${seen}`,
    );
  }
}

// Returns the JSON, and the keys that an object has more than once with the place of each one.
export function parseLooseJson(text) {
  const reader = new LooseJsonReader(text);
  return { json: reader.readDocument(), repeated: reader.repeated };
}
