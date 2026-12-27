// Moves over a YAML text: spaces, comments, indentation and the marks between documents.
import { TextReader } from "./text-reader.js";

// The characters that mean something at the start of a value, and those that do so inside [] and {}.
const SPECIAL = "-?:,[]{}#&*!|>'\"%@`";
const FLOW = ",[]{}";
const MARKER = /^(?:---|\.\.\.)$/;

export const isSpace = (character) => character === " " || character === "\t";
export const isEnd = (character) => character === undefined || character === "\n" || isSpace(character);
export const isQuote = (character) => character === "'" || character === '"';
export const isFlowSign = (character) => character !== undefined && FLOW.includes(character);

export class YamlReader extends TextReader {
  get nextCharacter() {
    return this.text[this.at + 1];
  }

  get column() {
    return this.columnOf(this.at);
  }

  columnOf(place) {
    return place - (this.text.lastIndexOf("\n", place - 1) + 1);
  }

  // What was read since a place.
  since(start) {
    return this.text.slice(start, this.at);
  }

  // Whether there is a --- or ... here, between two documents.
  isMarker(place = this.at) {
    const isLineStart = place === 0 || this.text[place - 1] === "\n";
    return isLineStart && MARKER.test(this.text.slice(place, place + 3)) && isEnd(this.text[place + 3]);
  }

  // Whether there is a "- " of a list here.
  isDash() {
    return this.character === "-" && isEnd(this.nextCharacter);
  }

  // Whether a text without quotes can start here.
  isPlainStart(place, inFlow) {
    const character = this.text[place];
    const next = this.text[place + 1];
    if (isEnd(character)) return false;
    if (!SPECIAL.includes(character)) return true;
    return "-?:".includes(character) && !isEnd(next) && !(inFlow && isFlowSign(next));
  }

  refuseComplexKey() {
    if (this.character !== "?" || !isEnd(this.nextCharacter)) return;
    throw this.wrong('keys with "? " are not supported.', 'las claves con "? " no se admiten.');
  }

  wrongIndent() {
    return this.wrong(
      "the indentation does not match the lines above.",
      "la sangría no coincide con las líneas de arriba.",
    );
  }

  // Moves to the next token, over spaces, line breaks and comments. Returns whether a tab indents it.
  skip() {
    let isLineStart = this.at === 0 || this.text[this.at - 1] === "\n";
    let hasTab = false;
    for (;;) {
      const { character } = this;
      if (character === "\n") {
        this.at++;
        isLineStart = true;
        hasTab = false;
      } else if (isSpace(character)) {
        hasTab ||= character === "\t" && isLineStart;
        isLineStart = false;
        this.at++;
      } else if (character === "#" && (this.at === 0 || isEnd(this.text[this.at - 1]))) {
        this.skipLine();
      } else {
        return hasTab && character !== undefined;
      }
    }
  }

  // As skip(), where the indentation matters.
  skipToValue() {
    if (this.skip()) throw this.wrong("tabs cannot be used to indent.", "no se puede sangrar con tabuladores.");
  }

  skipSpaces() {
    while (isSpace(this.character)) this.at++;
  }

  skipLine() {
    const end = this.text.indexOf("\n", this.at);
    this.at = end < 0 ? this.text.length : end;
  }

  // After a value, only a comment can follow on the same line.
  endLine() {
    const start = this.at;
    this.skipSpaces();
    if (this.isOver || this.character === "\n" || (this.character === "#" && this.at > start)) return;
    const [seen] = this.text.slice(this.at, this.at + 20).split("\n");
    throw this.wrong(`unexpected text: ${seen}`, `texto inesperado: ${seen}`);
  }
}
