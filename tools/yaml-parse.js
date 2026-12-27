// Reads YAML 1.2 with the core schema: the documents, and the lists and maps that indentation makes.
// Not supported: keys that are lists or maps ("? "), and tags other than the basic !!str, !!int...
import { YamlFlowParser } from "./yaml-flow.js";
import { YamlMap } from "./yaml-map.js";
import { isEnd, isQuote } from "./yaml-reader.js";
import { resolveTagged } from "./yaml-scalars.js";
import { findPlainEnd, readBlock, readPlain, readQuoted } from "./yaml-texts.js";

const ALIAS_KEY = /^\*[^\s,[\]{}]+[ \t]+:(?:\s|$)/;

class YamlParser extends YamlFlowParser {
  parse() {
    const documents = [];
    while (this.#findDocument()) documents.push(this.#readDocument());
    return documents;
  }

  // Moves to the start of the next document. Returns false if there are no more.
  #findDocument() {
    for (;;) {
      const hasDirectives = this.#skipDirectives();
      const isMarker = this.isMarker();
      if (isMarker && this.take("---")) return true;
      if (hasDirectives && !isMarker) throw this.wrong("--- is missing.", "falta ---.");
      if (this.isOver) return false;
      if (!isMarker) return true;
      this.#endDocument();
    }
  }

  // Lines such as "%YAML 1.2", before ---. Returns whether there are any.
  #skipDirectives() {
    this.skip();
    let hasSome = false;
    while (this.character === "%" && this.column === 0) {
      hasSome = true;
      this.skipLine();
      this.skip();
    }
    return hasSome;
  }

  #readDocument() {
    this.forgetAnchors();
    const value = this.#readValue(-1, false);
    this.skip();
    if (!this.isOver && !this.isMarker()) throw this.wrongIndent();
    if (this.character === ".") this.#endDocument();
    return value;
  }

  // Moves over "..."
  #endDocument() {
    this.at += 3;
    this.endLine();
  }

  // A value after "key:" or "- ". `parent` is the column of that key or dash.
  #readValue(parent, isAfterKey) {
    this.addToCount(1);
    const start = this.at;
    this.skipToValue();
    const isInline = !this.since(start).includes("\n") && this.at > 0 && parent >= 0;
    if (!this.#isInside(parent, isAfterKey, isInline)) return null;
    if (isInline && isAfterKey) {
      this.#refuseNested();
    } else {
      const map = this.#readMapHere();
      if (map) return map;
    }
    return this.#readWithProperties(this.readProperties(), parent, isAfterKey);
  }

  // After a line break, what follows has to be indented more. A list in a map can stay at the same column.
  #isInside(parent, isAfterKey, isInline = false) {
    if (this.isOver || this.isMarker()) return false;
    return isInline || this.column > parent || (isAfterKey && this.column === parent && this.isDash());
  }

  // An anchor or a tag can be on its own line, before the value.
  #readWithProperties(properties, parent, isAfterKey) {
    if (this.character !== "\n" && this.character !== "#") {
      return this.keepAnchor(properties, this.#readContent(parent, properties.tag));
    }
    const lineEnd = this.at;
    this.skipToValue();
    if (!this.#isInside(parent, isAfterKey)) {
      this.at = lineEnd;
      return this.keepAnchor(properties, resolveTagged("", properties.tag));
    }
    const map = this.#readMapHere();
    if (map) return this.keepAnchor(properties, map);
    const more = this.readProperties();
    const both = { ...more, tag: properties.tag ?? more.tag };
    return this.keepAnchor(properties, this.#readWithProperties(both, parent, isAfterKey));
  }

  #readContent(parent, tag) {
    if (this.isDash()) return this.#readList(this.column);
    this.refuseComplexKey();
    if (this.character === "|" || this.character === ">") return readBlock(this, parent);
    const value = this.#readInlineContent(parent, tag);
    this.endLine();
    return value;
  }

  #readInlineContent(parent, tag) {
    switch (this.character) {
      case "*":
        return this.readAlias();
      case "[":
      case "{":
        return this.readFlow();
      case "'":
      case '"':
        return tag ? resolveTagged(readQuoted(this), tag) : readQuoted(this);
      default:
        return resolveTagged(readPlain(this, parent, false), tag);
    }
  }

  // Reads "key:" if there is one here. Otherwise stays in place and returns undefined.
  #readKey() {
    const start = this.at;
    const properties = this.readProperties();
    const isLiteral = properties.tag === "!!str" || isQuote(this.character) || this.character === "*";
    const key = this.#readKeyText();
    if (key !== undefined) this.skipSpaces();
    if (key === undefined || this.character !== ":" || !isEnd(this.nextCharacter)) {
      this.at = start;
      return undefined;
    }
    this.at++;
    return { key: this.keepAnchor(properties, key), isLiteral };
  }

  #readKeyText() {
    if (isQuote(this.character)) return this.#readQuotedKey();
    const start = this.at;
    if (this.character === "*") {
      const isKey = ALIAS_KEY.test(this.text.slice(start, start + 200));
      return isKey ? this.textOfKey(start, this.readAlias()) : undefined;
    }
    if (!this.isPlainStart(start)) return undefined;
    this.at = findPlainEnd(this, start);
    return this.since(start);
  }

  #readQuotedKey() {
    const start = this.at;
    try {
      const key = readQuoted(this);
      return this.since(start).includes("\n") ? undefined : key;
    } catch {
      return undefined; // It is a value, and reading it as one says what is wrong.
    }
  }

  // The map that starts here, if there is one.
  #readMapHere() {
    const start = this.at;
    if (!this.#readKey()) return undefined;
    this.at = start;
    return this.#readMap(this.column);
  }

  // What comes after "key: " on the same line cannot be a list or another key.
  #refuseNested() {
    if (this.isDash()) {
      throw this.wrong("a list has to start on its own line.", "una lista tiene que empezar en su propia línea.");
    }
    const start = this.at;
    const hasProperties = this.character === "&" || this.character === "!";
    if (hasProperties || !this.#readKey()) return;
    throw this.wrongAt(
      start,
      'there is a second ": " on this line. Put the value in quotes.',
      'hay un segundo ": " en esta línea. Pon el valor entre comillas.',
    );
  }

  // Whether another item starts at this column.
  #hasMore(column) {
    this.skipToValue();
    if (this.isOver || this.isMarker() || this.column < column) return false;
    if (this.column > column) throw this.wrongIndent();
    return true;
  }

  #readList(column) {
    const list = [];
    do {
      if (!this.isDash()) break;
      this.at++;
      list.push(this.#readValue(column, false));
    } while (this.#hasMore(column));
    return list;
  }

  #readMap(column) {
    const map = new YamlMap();
    do {
      const start = this.at;
      const key = this.#readMapKey();
      const value = this.#readValue(column, true);
      this.putIn(map, { ...key, value }, start);
    } while (this.#hasMore(column));
    return map.finish();
  }

  #readMapKey() {
    if (this.isDash()) {
      throw this.wrong(
        "a list item cannot be here, among the keys of a map.",
        "aquí no puede ir un elemento de lista, entre las claves de un mapa.",
      );
    }
    this.refuseComplexKey();
    const key = this.#readKey();
    if (!key) throw this.wrong('a key followed by ": " was expected.', 'se esperaba una clave seguida de ": ".');
    return key;
  }
}

// Returns a list with the value of each document.
export function parseYaml(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?|(?<!\n)$/g, "\n");
  return new YamlParser(text).parse();
}
