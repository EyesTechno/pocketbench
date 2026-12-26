// Gives every PlantUML name an id that Mermaid accepts: letters, digits and underscores, and no reserved word.

const RESERVED = new Set([
  'accdescr', 'acctitle', 'activate', 'actor', 'alt', 'and', 'as', 'autonumber', 'box', 'break', 'call', 'class',
  'classdef', 'classdiagram', 'click', 'create', 'critical', 'cssclass', 'deactivate', 'default', 'destroy',
  'direction', 'else', 'end', 'flowchart', 'graph', 'href', 'interpolate', 'link', 'linkstyle', 'links', 'loop',
  'namespace', 'note', 'opt', 'option', 'over', 'par', 'participant', 'rect', 'state', 'style', 'subgraph', 'title',
]);

// Mermaid does not take accents that are apart from their letter, nor the letters after U+FFFF.
const NOT_READABLE = /(?:[^\p{L}0-9]|[\u{10000}-\u{10FFFF}])+/gu;
const LETTER_OR_NUMBER = /[\p{L}\p{M}\p{N}]/gu;

export class Names {
  constructor() {
    this.ids = new Map();
    this.used = new Set();
  }

  idFor(name) {
    if (!this.ids.has(name)) {
      const words = toWords(name.normalize('NFD').replace(/\p{M}/gu, ''), /[^A-Za-z0-9]+/g);
      this.ids.set(name, this.create(words));
    }
    return this.ids.get(name);
  }

  /** An id that people read, so it keeps the letters of other alphabets. Not every place of Mermaid takes it. */
  readableIdFor(name, readable) {
    if (!this.ids.has(name)) this.ids.set(name, this.create(toReadable(readable)));
    return this.ids.get(name);
  }

  create(words) {
    const startsWell = /^\p{L}/u.test(words);
    const base = startsWell && !RESERVED.has(words.toLowerCase()) ? words : `n_${words}`;
    let id = base;
    for (let count = 2; this.used.has(id.toLowerCase()); count += 1) id = `${base}_${count}`;
    this.used.add(id.toLowerCase());
    return id;
  }
}

function toWords(name, separators) {
  return name.replace(separators, '_').replace(/^_+|_+$/g, '');
}

function toReadable(name) {
  return toWords(name.normalize('NFC'), NOT_READABLE);
}

/** If readableIdFor would leave out some letters or numbers of this name. */
export function losesLetters(name) {
  const count = (text) => text.match(LETTER_OR_NUMBER)?.length ?? 0;
  return count(toReadable(name)) < count(name.normalize('NFC'));
}
