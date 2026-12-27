// The small parts of TOML: spaces, comments, keys and texts.
import { TextReader } from "./text-reader.js";

const ESCAPES = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", e: "\x1b", '"': '"', "\\": "\\" };
// "\xe9", "\u00e9" or "\U0001f600"
const UNICODE_ESCAPE = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|U([\da-fA-F]{8}))/y;
const LAST_CHARACTER = 0x10ffff;
const CONTROL = /[\0-\x08\x0b-\x1f\x7f]/;

const SPACES = /[ \t]*/y;
const SPACES_AND_LINES = /[ \t\n]*/y;
const COMMENT = /#[^\n]*/y;
const PLAIN_KEY = /[\w-]+/y;
// At the end of a line, it joins the next one.
const JOINED_LINES = /\\[ \t]*\n[ \t\n]*/y;
// Up to two quotes can be next to the three that close a long text.
const LAST_QUOTES = { '"': /"{1,5}/y, "'": /'{1,5}/y };

const isQuote = (character) => character === '"' || character === "'";
const isHalfCharacter = (code) => code >= 0xd800 && code < 0xe000;

export class TomlReader extends TextReader {
  need(part) {
    if (!this.take(part)) throw this.unexpected();
  }

  unexpected() {
    const [seen] = this.text.slice(this.at, this.at + 20).split("\n");
    if (seen) return this.wrong(`unexpected text: ${seen}`, `texto inesperado: ${seen}`);
    return this.wrong("something is missing at the end of the line.", "falta algo al final de la línea.");
  }

  skipSpaces() {
    this.match(SPACES);
  }

  skipComment() {
    const comment = this.match(COMMENT);
    if (comment && CONTROL.test(comment[0])) {
      throw this.wrong("the comment has a control character.", "el comentario tiene un carácter de control.");
    }
  }

  skipLines() {
    do {
      this.match(SPACES_AND_LINES);
      if (this.character !== "#") return;
      this.skipComment();
    } while (!this.isOver);
  }

  endLine() {
    this.skipSpaces();
    this.skipComment();
    if (!this.isOver && this.character !== "\n") throw this.unexpected();
  }

  // The parts of a key such as servers."my server".port
  readKey() {
    const path = [];
    do {
      this.skipSpaces();
      path.push(this.#readKeyPart());
      this.skipSpaces();
    } while (this.take("."));
    return path;
  }

  #readKeyPart() {
    const plain = this.match(PLAIN_KEY);
    if (plain) return plain[0];
    if (!isQuote(this.character) || this.#isLongQuote()) throw this.unexpected();
    return this.#readShortText();
  }

  // A text in quotes, or in three of them if it has several lines.
  readText() {
    return this.#isLongQuote() ? this.#readLongText() : this.#readShortText();
  }

  #isLongQuote() {
    return this.text.startsWith(this.character.repeat(3), this.at);
  }

  #readShortText() {
    const start = this.at;
    const quote = this.character;
    this.at++;
    let value = "";
    while (!this.take(quote)) {
      if (this.isOver || this.character === "\n") throw this.#unclosed(start);
      value += this.#readCharacter(quote, false);
    }
    return value;
  }

  #readLongText() {
    const start = this.at;
    const quote = this.character;
    this.at += 3;
    this.take("\n");
    let value = "";
    while (!this.isOver) {
      const count = this.match(LAST_QUOTES[quote])?.[0].length ?? 0;
      if (count >= 3) return value + quote.repeat(count - 3);
      value += count ? quote.repeat(count) : this.#readCharacter(quote, true);
    }
    throw this.#unclosed(start);
  }

  #unclosed(start) {
    return this.wrongAt(start, "a quote never closes.", "hay unas comillas sin cerrar.");
  }

  #readCharacter(quote, isLong) {
    const { character } = this;
    if (character === "\\" && quote === '"') return this.#readEscape(isLong);
    if (CONTROL.test(character)) {
      throw this.wrong("the text has a control character.", "el texto tiene un carácter de control.");
    }
    this.at++;
    return character;
  }

  // What a backslash and the characters after it mean.
  #readEscape(isLong) {
    const start = this.at;
    const [written, ...digits] = this.match(UNICODE_ESCAPE) || [];
    if (written) {
      const code = parseInt(digits.find(Boolean), 16);
      if (code <= LAST_CHARACTER && !isHalfCharacter(code)) return String.fromCodePoint(code);
      throw this.wrongAt(start, `${written} is not a character.`, `${written} no es un carácter.`);
    }
    if (isLong && this.match(JOINED_LINES)) return "";
    const next = this.text[this.at + 1] ?? "";
    if (!Object.hasOwn(ESCAPES, next)) {
      throw this.wrong(
        `\\${next} is not a valid escape. In paths, use 'single quotes'.`,
        `\\${next} no es un escape válido. En las rutas, usa 'comillas simples'.`,
      );
    }
    this.at += 2;
    return ESCAPES[next];
  }
}
