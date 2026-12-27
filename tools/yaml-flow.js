// The parts of YAML that can go on one line: anchors, tags, and the lists and maps between [] and {}.
import { isLongNumber, isTree } from "./parse-json.js";
import { YamlMap } from "./yaml-map.js";
import { YamlReader, isEnd, isFlowSign, isQuote } from "./yaml-reader.js";
import { resolveTagged } from "./yaml-scalars.js";
import { readPlain, readQuoted } from "./yaml-texts.js";

const KNOWN_TAG = /^!!(?:str|int|float|bool|null|map|seq)$/;
const TAG = /!\S*/y;
const NAME = /[^\s,[\]{}]+/y;
const MAX_VALUES = 1e6;

const isOpenBracket = (character) => character === "[" || character === "{";

export class YamlFlowParser extends YamlReader {
  #count = 0;
  #anchors = new Map(); // The value of each &name, and how many values it has inside.

  forgetAnchors() {
    this.#anchors = new Map();
  }

  addToCount(amount) {
    this.#count += amount;
    if (this.#count > MAX_VALUES) {
      throw this.wrong("the document has too many values.", "el documento tiene demasiados valores.");
    }
  }

  // The name after & or *.
  #readName() {
    this.at++;
    const [name] = this.match(NAME) ?? [];
    if (name) return name;
    this.at--;
    throw this.wrong("a name is missing after & or *.", "falta un nombre después de & o *.");
  }

  readAlias() {
    const start = this.at;
    const name = this.#readName();
    if (!this.#anchors.has(name)) {
      throw this.wrongAt(start, `*${name} is not defined before.`, `*${name} no está definido antes.`);
    }
    const { value, size } = this.#anchors.get(name);
    this.addToCount(size);
    return value;
  }

  // Reads &anchor and !!tag, which keepAnchor() needs once the value is known.
  readProperties() {
    const properties = { anchor: undefined, tag: undefined, countBefore: this.#count };
    while (this.character === "&" || this.character === "!") {
      if (this.character === "&") properties.anchor = this.#readName();
      else properties.tag = this.#readTag();
      this.skipSpaces();
    }
    return properties;
  }

  #readTag() {
    const start = this.at;
    const [tag] = this.match(TAG);
    if (KNOWN_TAG.test(tag)) return tag;
    throw this.wrongAt(start, `JSON has nothing like the tag ${tag}.`, `JSON no tiene nada como la etiqueta ${tag}.`);
  }

  // Returns the value.
  keepAnchor({ anchor, countBefore }, value) {
    if (anchor) this.#anchors.set(anchor, { value, size: this.#count - countBefore + 1 });
    return value;
  }

  // A value inside [] or {}, or one of these.
  readFlow() {
    this.addToCount(1);
    const start = this.at;
    const properties = this.readProperties();
    const hasProperties = this.at > start;
    this.skip();
    if (this.character === "*") return this.readAlias();
    return this.keepAnchor(properties, this.#readFlowContent(properties.tag, hasProperties));
  }

  #readFlowContent(tag, hasProperties) {
    if (isQuote(this.character)) return readQuoted(this);
    if (this.character === "[") return this.#readFlowList();
    if (this.character === "{") return this.#readFlowMap();
    const isEmpty = hasProperties && !this.isPlainStart(this.at, true);
    return resolveTagged(isEmpty ? "" : readPlain(this, -1, true), tag);
  }

  #readFlowList() {
    const list = [];
    this.#readEntries("[", "]", () => {
      const entry = this.#readFlowEntry(true);
      if (!entry.isPair) {
        list.push(entry.alone);
        return;
      }
      // In [a: 1], the pair is a map.
      const map = new YamlMap();
      map.put(entry);
      list.push(map.finish());
    });
    return list;
  }

  #readFlowMap() {
    const map = new YamlMap();
    this.#readEntries("{", "}", () => this.putIn(map, this.#readFlowEntry(false)));
    return map.finish();
  }

  // `place` is where the key is, for the error.
  putIn(map, entry, place = this.at) {
    if (map.put(entry)) return;
    throw this.wrongAt(place, `the key "${entry.key}" appears twice.`, `la clave "${entry.key}" está repetida.`);
  }

  #readEntries(open, close, readEntry) {
    const start = this.at;
    this.at++;
    for (;;) {
      this.skip();
      if (this.isOver || this.isMarker()) {
        throw this.wrongAt(start, `${open} never closes.`, `${open} no se cierra.`);
      }
      if (this.take(close)) return;
      readEntry();
      this.skip();
      if (!this.take(",") && !this.isOver && this.character !== close) {
        throw this.wrong(`a comma or ${close} is missing.`, `falta una coma o ${close}.`);
      }
    }
  }

  // "key: value", or something alone, which is a value in a list and a key without value in a map.
  #readFlowEntry(inList) {
    this.refuseComplexKey();
    const start = this.at;
    const isJson = isQuote(this.character) || isOpenBracket(this.character);
    const isWithoutKey = this.character === ":" && !this.isPlainStart(this.at, true);
    const alone = isWithoutKey ? null : this.readFlow();
    const written = this.since(start);
    this.skip();
    const isPair = this.#isColon(isJson) && !(inList && this.since(start).includes("\n"));
    if (inList && !isPair) return { isPair, alone };

    const text = this.textOfKey(start, alone);
    const key = isJson ? text : (keyAsWritten(written) ?? text);
    const isLiteral = isJson || /^\*|!!str\s/.test(written);
    if (!isPair) return { isPair, key, value: null, isLiteral };
    this.at++;
    return { isPair, key, value: this.#readPairValue(), isLiteral };
  }

  // The text of a key from its value, where `place` is where it starts.
  textOfKey(place, value) {
    if (isTree(value)) {
      throw this.wrongAt(place, "a key cannot be a list or a map.", "una clave no puede ser una lista ni un mapa.");
    }
    return isLongNumber(value) ? value.rawJSON : String(value);
  }

  // After a key in quotes, the value can follow the colon without a space.
  #isColon(isAfterQuote) {
    const { nextCharacter } = this;
    return this.character === ":" && (isAfterQuote || isEnd(nextCharacter) || isFlowSign(nextCharacter));
  }

  #readPairValue() {
    this.skip();
    const isEmpty = !this.isOver && ",]}".includes(this.character);
    return isEmpty ? null : this.readFlow();
  }
}

// In {1.0: a} the key is "1.0" and not the number. Null if what is written is not the key itself, as in {*alias : a}.
function keyAsWritten(written) {
  const source = written.replace(/^(?:[&!]\S*\s+)+/, "");
  return /^\*|\n/.test(source) ? null : source;
}
