import { fail } from "./fail.js";

// Goes over a text from start to end. It is the base of the readers of each format.
export class TextReader {
  constructor(text) {
    this.text = text;
    this.at = 0;
  }

  // The character at this place, or undefined at the end.
  get character() {
    return this.text[this.at];
  }

  get isOver() {
    return this.at >= this.text.length;
  }

  // Moves over a part, if it is here.
  take(part) {
    if (!this.text.startsWith(part, this.at)) return false;
    this.at += part.length;
    return true;
  }

  // Moves over what an expression with the flag "y" finds here, and returns it.
  match(regex) {
    regex.lastIndex = this.at;
    const found = regex.exec(this.text);
    if (found) this.at += found[0].length;
    return found;
  }

  wrongAt(place, en, es) {
    const line = this.text.slice(0, place).split("\n").length;
    return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`);
  }

  wrong(en, es) {
    return this.wrongAt(this.at, en, es);
  }
}
