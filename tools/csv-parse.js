import { fail } from "./fail.js";

const count = (line, mark) => line.split(mark).length - 1;

// The separator that appears most in the first line, ignoring quoted text.
export function guessSeparator(text) {
  const first =
    text
      .replace(/"(?:[^"]|"")*"/g, "")
      .split(/\r?\n/)
      .find((line) => line.trim()) || "";
  return [",", ";", "\t", "|"].reduce((best, mark) => (count(first, mark) > count(first, best) ? mark : best));
}

// Excel starts a file with "sep=;" to say its separator. It is not a row.
const SEPARATOR_LINE = /^sep=(.)(?:\r\n?|\n|$)/i;

class CsvReader {
  #text;
  #mark;
  #at;
  #line;

  constructor(text, mark, start) {
    this.#text = text;
    this.#mark = mark;
    this.#at = start;
    this.#line = 1 + count(text.slice(0, start), /\r\n?|\n/);
  }

  read() {
    const rows = [];
    while (this.#at < this.#text.length) {
      const { hasQuotes, ...row } = this.#readRow();
      if (hasQuotes || row.cells.length > 1 || row.cells[0].trim()) rows.push(row);
    }
    return rows;
  }

  #readRow() {
    const row = { line: this.#line, cells: [], hasQuotes: false };
    let hasMore = true;
    while (hasMore) {
      const isQuoted = this.#text[this.#at] === '"';
      row.hasQuotes ||= isQuoted;
      row.cells.push(isQuoted ? this.#readQuoted(row.line) : this.#readPlain());
      hasMore = this.#text[this.#at] === this.#mark;
      if (hasMore) this.#at++;
    }
    if (this.#text[this.#at] === "\r") this.#at++;
    if (this.#text[this.#at] === "\n") this.#at++;
    this.#line++;
    return row;
  }

  // A value in quotes, where "" is one quote.
  #readQuoted(rowLine) {
    let cell = "";
    do {
      this.#at++;
      const end = this.#text.indexOf('"', this.#at);
      if (end < 0) {
        throw fail(
          `Line ${rowLine}: a quoted value never closes.`,
          `Línea ${rowLine}: hay un valor entre comillas sin cerrar.`,
        );
      }
      cell += this.#text.slice(this.#at, end);
      this.#at = end + 1;
      if (this.#text[this.#at] === '"') cell += '"';
    } while (this.#text[this.#at] === '"');
    this.#line += count(cell, "\n");
    if (!this.#isCellEnd()) {
      throw fail(
        `Line ${this.#line}: there is text after the closing quote.`,
        `Línea ${this.#line}: hay texto después de las comillas de cierre.`,
      );
    }
    return cell;
  }

  #readPlain() {
    const start = this.#at;
    while (!this.#isCellEnd()) this.#at++;
    return this.#text.slice(start, this.#at);
  }

  #isCellEnd() {
    const character = this.#text[this.#at];
    return character === undefined || character === this.#mark || character === "\n" || character === "\r";
  }
}

// RFC 4180, for any separator and line ending. Returns [{ line, cells }], without blank lines.
export function parseCsv(input, separator) {
  const text = input.replace(/^\uFEFF/, "");
  const [declaration = "", declared] = SEPARATOR_LINE.exec(text) || [];
  return new CsvReader(text, separator || declared || guessSeparator(text), declaration.length).read();
}
