// Reads TOML 1.1. Dates have no equivalent in JSON and stay as text.
import { fail } from "./fail.js";
import { TomlReader } from "./toml-reader.js";
import { MOMENT, isRealMoment, readNumber } from "./toml-scalars.js";
import { TomlTables } from "./toml-tables.js";

const WORD = /[^\s,\]}#=]+/y;
const NOT_IN_JSON = /^[-+]?(?:inf|nan)$/;

class TomlParser extends TomlReader {
  #tables = new TomlTables();

  parse() {
    let table = this.#tables.root;
    this.skipLines();
    while (!this.isOver) {
      if (this.character === "[") table = this.#readHeader();
      else this.#readPair(table);
      this.endLine();
      this.skipLines();
    }
    return this.#tables.root;
  }

  // Reads [table] or [[list of tables]] and returns the table where the next pairs go.
  #readHeader() {
    const start = this.at;
    const isList = this.take("[[");
    if (!isList) this.need("[");
    const path = this.readKey();
    this.need(isList ? "]]" : "]");
    const table = isList ? this.#tables.openInList(path) : this.#tables.open(path);
    if (!table) throw this.#definedTwice(start, path);
    return table;
  }

  // Reads "key = value" and puts it in a table.
  #readPair(table) {
    const start = this.at;
    const path = this.readKey();
    this.need("=");
    this.skipSpaces();
    const value = this.#readValue();
    if (!this.#tables.put(table, path, value)) throw this.#definedTwice(start, path);
  }

  #definedTwice(start, path) {
    const name = path.join(".");
    return this.wrongAt(start, `${name} is defined twice.`, `${name} está definido dos veces.`);
  }

  #readValue() {
    switch (this.character) {
      case '"':
      case "'":
        return this.readText();
      case "[":
        return this.#readList();
      case "{":
        return this.#readInlineTable();
      default:
        return this.#readMoment() ?? this.#readWord();
    }
  }

  #readList() {
    const list = [];
    this.need("[");
    this.#readItems("]", () => list.push(this.#readValue()));
    return list;
  }

  #readInlineTable() {
    const table = this.#tables.createInline();
    this.need("{");
    this.#readItems("}", () => this.#readPair(table));
    this.#tables.close(table);
    return table;
  }

  // What goes between commas, which can take several lines, until the bracket that closes.
  #readItems(close, readItem) {
    this.skipLines();
    while (!this.take(close)) {
      readItem();
      this.skipLines();
      if (this.take(close)) return;
      this.need(",");
      this.skipLines();
    }
  }

  // Undefined if there is no date or time here.
  #readMoment() {
    const start = this.at;
    const found = this.match(MOMENT);
    if (!found) return undefined;
    const [written] = found;
    if (isRealMoment(found)) return written;
    throw this.wrongAt(start, `${written} is not a valid date or time.`, `${written} no es una fecha u hora válida.`);
  }

  // A number, true or false.
  #readWord() {
    const start = this.at;
    const word = this.match(WORD)?.[0] ?? "";
    if (word === "true" || word === "false") return word === "true";
    const number = readNumber(word);
    if (number !== undefined) return number;
    this.at = start;
    throw this.#notValue(word);
  }

  #notValue(word) {
    if (NOT_IN_JSON.test(word)) {
      return fail(`JSON has no way to write ${word}.`, `JSON no tiene forma de escribir ${word}.`);
    }
    if (!word || /["'[{]/.test(word)) return this.unexpected();
    return this.wrong(`${word} is not a value. Text needs quotes.`, `${word} no es un valor. El texto lleva comillas.`);
  }
}

export function parseToml(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  return new TomlParser(text).parse();
}
