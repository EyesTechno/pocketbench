// The values that a PDF is made of, and how to read them from its bytes.
// A number, a boolean, null and a list are those of JavaScript, and a dictionary is a Map with names as text.

export class Name {
  constructor(text) {
    this.text = text;
  }
}

// A text, with a character for each byte.
export class Text {
  constructor(bytes) {
    this.bytes = bytes;
  }
}

// Points at an object of the document.
export class Ref {
  constructor(id) {
    this.id = id;
  }
}

export class Stream {
  constructor(dict, bytes) {
    this.dict = dict;
    this.bytes = bytes;
  }
}

// A word such as "endobj", which is not a value.
class Word {
  constructor(text) {
    this.text = text;
  }
}

// What is wrong in the bytes. openPdf() looks for another way to read them.
export class Damaged extends Error {}

export const isName = (value, text) => value instanceof Name && value.text === text;

const codesOf = (text) => new Set(Array.from(text, (character) => character.charCodeAt(0)));
const SPACES = codesOf("\0\t\n\f\r ");
const LIMITS = codesOf("()<>[]{}/%");
const DIGITS = codesOf("0123456789");
const [LF, CR, PERCENT, SLASH, HASH, BACKSLASH] = Array.from("\n\r%/#\\", (sign) => sign.charCodeAt(0));
const [OPEN, CLOSE, LESS, MORE, OPEN_LIST, CLOSE_LIST] = Array.from("()<>[]", (sign) => sign.charCodeAt(0));
const ESCAPES = new Map(Object.entries({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }));
const VALUES = new Map(Object.entries({ true: true, false: false, null: null }));
const MOST_LEVELS = 500;

export const isSpace = (code) => SPACES.has(code);
export const isDigit = (code) => DIGITS.has(code);

export class Reader {
  constructor(bytes, at = 0) {
    this.bytes = bytes;
    this.at = at;
    this.level = 0;
  }

  skipSpaces() {
    const { bytes } = this;
    while (isSpace(bytes[this.at]) || bytes[this.at] === PERCENT) {
      if (bytes[this.at] === PERCENT) while (this.at < bytes.length && !this.isAtLineEnd()) this.at++;
      else this.at++;
    }
  }

  isAtLineEnd() {
    return this.bytes[this.at] === LF || this.bytes[this.at] === CR;
  }

  // The characters up to a space or a sign.
  takeWord() {
    const { bytes } = this;
    const start = this.at;
    while (this.at < bytes.length && !isSpace(bytes[this.at]) && !LIMITS.has(bytes[this.at])) this.at++;
    return String.fromCharCode(...bytes.subarray(start, Math.min(this.at, start + 1000)));
  }

  // The next value, or a word that is not one.
  readAny() {
    this.skipSpaces();
    const { bytes } = this;
    if (this.at >= bytes.length) throw new Damaged("It ends too soon");
    const code = bytes[this.at];
    if (code === SLASH) return this.readName();
    if (code === OPEN) return this.readText();
    if (code === LESS) return bytes[this.at + 1] === LESS ? this.readInside(() => this.readDict()) : this.readHexText();
    if (code === OPEN_LIST) return this.readInside(() => this.readList());
    if (LIMITS.has(code)) throw new Damaged(`Unexpected ${String.fromCharCode(code)}`);
    const word = this.takeWord();
    if (VALUES.has(word)) return VALUES.get(word);
    const isNumber = /^[+-]*(\d+\.?\d*|\.\d+)/.test(word);
    return isNumber ? this.finishNumber(word) : new Word(word);
  }

  read() {
    const value = this.readAny();
    if (value instanceof Word) throw new Damaged(`Unexpected ${value.text}`);
    return value;
  }

  isWord(text) {
    const start = this.at;
    this.skipSpaces();
    if (this.takeWord() === text) return true;
    this.at = start;
    return false;
  }

  readInside(readIt) {
    this.level++;
    if (this.level > MOST_LEVELS) throw new Damaged("Too many levels");
    const value = readIt();
    this.level--;
    return value;
  }

  // "12 0 R" is not three values, but one that points at an object.
  finishNumber(word) {
    const number = Number.parseFloat(word.replace(/^[+-]+/, (signs) => (signs.includes("-") ? "-" : "")));
    if (!/^\d+$/.test(word)) return number;
    const start = this.at;
    this.skipSpaces();
    if (/^\d+$/.test(this.takeWord()) && this.isWord("R")) return new Ref(number);
    this.at = start;
    return number;
  }

  readName() {
    this.at++;
    const word = this.takeWord();
    return new Name(word.replace(/#([\da-f]{2})/gi, (_, pair) => String.fromCharCode(parseInt(pair, 16))));
  }

  readList() {
    this.at++;
    const list = [];
    for (;;) {
      this.skipSpaces();
      if (this.bytes[this.at] === CLOSE_LIST) break;
      list.push(this.read());
    }
    this.at++;
    return list;
  }

  readDict() {
    this.at += 2;
    const dict = new Map();
    for (;;) {
      this.skipSpaces();
      if (this.bytes[this.at] === MORE) break;
      const key = this.read();
      if (!(key instanceof Name)) throw new Damaged("A dictionary has a value without its name");
      dict.set(key.text, this.read());
    }
    this.at += 2;
    return dict;
  }

  readHexText() {
    const end = this.bytes.indexOf(MORE, this.at);
    if (end < 0) throw new Damaged("A text does not end");
    const written = Array.from(this.bytes.subarray(this.at + 1, end), (code) => String.fromCharCode(code)).join("");
    this.at = end + 1;
    // A digit alone at the end has a 0 after it.
    const pairs = `${written.replace(/[^\da-f]/gi, "")}0`.match(/../g) ?? [];
    return new Text(pairs.map((pair) => String.fromCharCode(parseInt(pair, 16))).join(""));
  }

  readText() {
    const { bytes } = this;
    let text = "";
    let depth = 0;
    for (; this.at < bytes.length; this.at++) {
      const code = bytes[this.at];
      if (code === BACKSLASH) {
        text += this.readEscape();
        continue;
      }
      if (code === CLOSE) depth--;
      if (!depth && code === CLOSE) {
        this.at++;
        return new Text(text.slice(1));
      }
      if (code === OPEN) depth++;
      // Any line break inside a text is a \n.
      if (code === CR && bytes[this.at + 1] === LF) continue;
      text += code === CR ? "\n" : String.fromCharCode(code);
    }
    throw new Damaged("A text does not end");
  }

  // What comes after \, which stays on its last character.
  readEscape() {
    const { bytes } = this;
    this.at++;
    const code = bytes[this.at];
    if (code === CR && bytes[this.at + 1] === LF) this.at++;
    if (code === CR || code === LF) return "";
    if (!isDigit(code)) return ESCAPES.get(String.fromCharCode(code)) ?? String.fromCharCode(code);
    let digits = "";
    while (digits.length < 3 && isDigit(bytes[this.at])) digits += String.fromCharCode(bytes[this.at++]);
    this.at--;
    return String.fromCharCode(parseInt(digits, 8) & 255);
  }
}
