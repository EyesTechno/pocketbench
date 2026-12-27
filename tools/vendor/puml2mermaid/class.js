// Class diagrams, and the object and entity diagrams that share their statements.

import { describeBody, hasColour, relationPattern, relationText } from './arrow.js';
import { boxStyle } from './colours.js';
import { commonRules, heading, HIDE } from './common.js';
import { readMember } from './members.js';
import { losesLetters, Names } from './names.js';
import { NOT_UNDERSTOOD, STYLING } from './reader.js';
import { noteRules } from './notes.js';
import { ADDRESS, COLOURS, HYPHENS, NO_ADDRESS, NO_MORE_DOTS, STEREOTYPE } from './patterns.js';
import { NO_TEXT, stackTexts, toMermaidText, unquote, withoutSpot } from './text.js';

// A colon alone starts a label, but two are part of a name: shop::Order
const PLAIN_NAME = String.raw`\.?[\p{L}\p{N}_$@\\?](?:[\p{L}\p{N}_.$@\\/?]|::)*${NO_MORE_DOTS}${HYPHENS}`;
const GENERIC = String.raw`<[^-<>]+(?:<[^<>]*>[^<>]*)*>`;
const NAME = String.raw`"[^"]+"|${PLAIN_NAME}(?:${GENERIC})?`;
const RELATION = relationPattern(NAME);
// A dot can be a line too, as in `A.B`, but `shop.Order : total` is a member of a class.
const FULL_NAME = String.raw`[\p{L}\p{N}_$@]+(?:\.[\p{L}\p{N}_$@]+)+`;
const ASSOCIATION_CLASS = new RegExp(
  String.raw`^\((?<first>${NAME})\s*,\s*(?<second>${NAME})\)\s*[-.]+\s*(?<third>${NAME})$`, 'u');
const STEREOTYPES = String.raw`(?<stereotypes>(?:\s*${STEREOTYPE})*)`;

const KEYWORDS = {
  class: '', 'abstract class': 'abstract', abstract: 'abstract', interface: 'interface', enum: 'enumeration',
  annotation: 'annotation', entity: 'entity', struct: 'struct', exception: 'exception', protocol: 'protocol',
  metaclass: 'metaclass', stereotype: 'stereotype', dataclass: 'dataclass', record: 'record', object: '', map: '',
};
// The longest first, so that `abstract class` is not read as `abstract`.
const KEYWORD = Object.keys(KEYWORDS)
  .sort((one, other) => other.length - one.length)
  .join('|')
  .replace(' ', '\\s+');

// What comes after `extends` and `implements`, up to the colours or the brace.
const PARENTS = String.raw`[^\s{#]+(?:\s+(?!implements\s)[^\s{#]+)*`;
const DECLARATION = new RegExp(
  String.raw`^(?:[-+#~]\s*)?(?<keyword>${KEYWORD})\s+(?<first>${NAME})(?:\s+as\s+(?<second>${NAME}))?`
  // `Box<T>` is a name, but not `Box <T>` nor `"Box"<T>`.
  + String.raw`(?:\s*(?<=[\s"])(?<generic>${GENERIC}))?${STEREOTYPES}`
  + String.raw`${ADDRESS}(?<colours>${COLOURS})(?:\s+extends\s+(?<parents>${PARENTS}))?`
  + String.raw`(?:\s+implements\s+(?<interfaces>${PARENTS}))?`
  + String.raw`(?<lastColours>${COLOURS})\s*(?<body>\{(?<inline>.*)\}|\{)?$`,
  'iu',
);

// A name of several words without quotes: `package Web shop {`. After it there can be an address, `[[…]]`.
const WORD = String.raw`(?:(?!\[\[)[^\s"{<#])+`;
const WORDS = String.raw`${WORD}(?:\s+${WORD})*?`;
const PACKAGE = new RegExp(
  String.raw`^(?<keyword>package|namespace|rectangle|folder|frame|node|cloud|database|component)`
  + String.raw`(?:\s+(?<first>${NAME}|${WORDS}))?(?:\s+as\s+(?<second>${NAME}))?(?:\s*${STEREOTYPE})*`
  + String.raw`${ADDRESS}(?<colours>${COLOURS})\s*\{(?<empty>\s*\})?$`,
  'iu',
);

// In a map, `key *--> Order` is a line from the key to another object.
const MAP_ENTRY = new RegExp(String.raw`^(?<key>.+?)(?<!\s)\s*\*-+>\s*(?<to>${NAME})$`, 'u');

const LEFT_HEADS = { '<|': '<|', '^': '<|', '<||': '<|', '*': '*', o: 'o', '<': '<', '<<': '<' };
const RIGHT_HEADS = { '|>': '|>', '^': '|>', '||>': '|>', '*': '*', o: 'o', '>': '>', '>>': '>' };

// The ends of the lines in entity diagrams say how many there are. Class diagrams say it with words.
const COUNTS = {
  '||': '1', '|o': '0..1', 'o|': '0..1', '}|': '1..*', '|{': '1..*', '}o': '0..*', 'o{': '0..*', '}': '*', '{': '*',
};

class ClassDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.classes = new Map();
    this.shortNames = new Map();
    this.scopes = [];
    this.packages = new Set();
    this.separator = '.';
    this.relations = [];
    this.notes = new Map();
    this.freeNotes = [];
    this.lastClass = null;
    this.lastRelation = null;
  }

  get path() {
    const start = this.scopes.findLastIndex((scope) => scope.isComplete);
    return this.scopes.slice(Math.max(start, 0)).flatMap((scope) => scope.path);
  }

  /** The class with this name, which is created on its first use. */
  find(written) {
    const { path, name, generic } = splitName(written, this.separator);
    const known = this.lookUp(path, name);
    if (known) return known;
    // A name with dots is complete. A short one belongs to the package around it.
    const fullPath = path.length > 0 ? path : this.path;
    const fullName = [...fullPath, name].join('.');
    const created = {
      id: this.names.idFor(fullName),
      label: toMermaidText(name + generic),
      parameters: toMermaidText(generic),
      path: fullPath,
      stereotypes: [],
      members: [],
    };
    this.classes.set(fullName, created);
    if (!this.shortNames.has(name)) this.shortNames.set(name, created);
    return created;
  }

  /** Looks in the package around the name, then in the one around that, and so on. */
  lookUp(path, name) {
    const around = this.path;
    for (let depth = around.length; depth >= 0; depth -= 1) {
      const known = this.classes.get([...around.slice(0, depth), ...path, name].join('.'));
      if (known) return known;
    }
    return path.length === 0 ? this.shortNames.get(name) : undefined;
  }

  declare(groups, line) {
    const { keyword, first, second, generic, stereotypes, parents, interfaces, body, inline } = groups;
    // Both `"Long name" as X` and `X as "Long name"` are valid.
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const declared = this.find(isLabelFirst ? second : first);
    if (second !== undefined) declared.label = toMermaidText(unquote(isLabelFirst ? first : second));
    if (generic) this.setParameters(declared, toMermaidText(generic));
    this.lastClass = declared;
    this.decorate(declared, groups, line);
    this.addStereotypes(declared, KEYWORDS[keyword.toLowerCase().replace(/\s+/, ' ')], stereotypes);
    this.addParents(declared, parents, '--|>');
    this.addParents(declared, interfaces, '..|>');
    if (inline) this.addMember(declared, { ...line, text: inline.trim() });
    else if (body === '{') this.readBody(declared);
  }

  /** If the class is declared again with other parameters, as in PlantUML the last ones are the good ones. */
  setParameters(declared, parameters) {
    const { label, parameters: before } = declared;
    const name = label.endsWith(before) ? label.slice(0, label.length - before.length) : label;
    Object.assign(declared, { label: name + parameters, parameters });
  }

  decorate(declared, { colours, lastColours, address }, line) {
    declared.style = boxStyle(colours || lastColours, line, this.reader) || declared.style;
    if (address) this.reader.lose(line, NO_ADDRESS);
  }

  addStereotypes(declared, own, written) {
    const texts = [...written.matchAll(/<<(.*?)>>/g)].map((match) => toMermaidText(withoutSpot(match[1])));
    for (const text of [own, ...texts]) {
      if (text && !declared.stereotypes.includes(text)) declared.stereotypes.push(text);
    }
  }

  addParents(declared, names, arrow) {
    for (const name of splitOutsideGenerics(names ?? '')) {
      this.relations.push({ from: declared, arrow, to: this.find(name) });
    }
  }

  readBody(declared) {
    let depth = 0;
    for (let line = this.reader.next(); line; line = this.reader.next()) {
      if (line.text === '}' && depth === 0) return;
      if (line.text.endsWith('{')) depth += 1;
      if (line.text.startsWith('}')) depth -= 1;
      this.addMember(declared, line);
    }
  }

  addMember(declared, line) {
    const entry = line.text.match(MAP_ENTRY);
    if (entry) {
      const { key, to } = entry.groups;
      this.relations.push({ from: declared, arrow: '*--', to: this.find(to), label: key });
      return;
    }
    const member = readMember(line.text);
    if (member.text) declared.members.push(member.text);
    if (member.separator) this.reader.lose(line, 'Mermaid has no headings between members');
  }

  openPackage({ keyword, first, second, empty, colours, address }, line) {
    if (colours) this.reader.lose(line, STYLING);
    if (address) this.reader.lose(line, NO_ADDRESS);
    const isAliasSecond = second !== undefined && !second.startsWith('"');
    const name = unquote((isAliasSecond ? first : second ?? first) ?? keyword);
    // Dots in a namespace are levels, as in Java. In quotes they are part of the text.
    const isPlain = first === undefined || !first.startsWith('"');
    const parts = this.separator ? name.split(this.separator).filter(Boolean) : [name];
    const isComplete = parts.length > 1 && parts[0] === this.path[0];
    const path = isPlain || isComplete ? parts : [name];
    for (const used of [name, second, path.at(-1)]) this.packages.add(unquote(used ?? name));
    if (path.some(losesLetters)) this.reader.lose(line, 'Mermaid does not take all the letters of this name');
    this.scopes.push({ path, isComplete, classesBefore: this.classes.size });
    this.reader.checkDepth(this.scopes);
    if (empty) this.closeScope(line);
  }

  closeScope(line) {
    const scope = this.scopes.pop();
    if (!scope) this.reader.lose(line, 'there is nothing to close');
    // A diagram with packages and no classes is better as a flowchart, which can draw them.
    else if (this.classes.size === 0) this.reader.lose(line, NOT_UNDERSTOOD);
    else if (this.classes.size === scope.classesBefore) this.loseEmpty(scope, line);
  }

  loseEmpty({ path }, line) {
    if (path.length > 0) this.reader.lose(line, `the package ${path.at(-1)} has no new classes, so it is not drawn`);
  }

  relate(groups, line) {
    const { left = '', body, right = '' } = groups;
    const { isDotted, isHidden } = describeBody(body);
    if (this.attachNote(groups)) {
      if (groups.label) this.reader.lose(line, 'Mermaid has no text on the line of a note');
      return;
    }
    if (this.isPackage(groups.from) || this.isPackage(groups.to)) {
      this.reader.lose(line, 'Mermaid cannot join packages in a class diagram');
      return;
    }
    const from = this.findEnd(groups.from);
    const to = this.findEnd(groups.to);
    this.lastRelation = null;
    if (isHidden) return;
    if (hasColour(groups)) this.reader.lose(line, STYLING);
    const fromHead = LEFT_HEADS[left] ?? '';
    const toHead = RIGHT_HEADS[right] ?? '';
    this.lastRelation = {
      from,
      fromCount: groups.fromCount ?? COUNTS[left],
      arrow: `${fromHead}${isDotted ? '..' : '--'}${toHead}`,
      toCount: groups.toCount ?? COUNTS[right],
      to,
      label: relationText(groups),
    };
    this.relations.push(this.lastRelation);
    const isLost = (left && !fromHead && !COUNTS[left]) || (right && !toHead && !COUNTS[right]);
    if (isLost) this.reader.lose(line, 'Mermaid does not have this end of a line');
  }

  // In `Order::total --> Price` the line starts at a member. Mermaid only joins classes.
  findEnd(name) {
    const { path, name: ownName } = splitName(name, this.separator);
    const isWhole = this.separator === '::' || name.startsWith('"') || this.lookUp(path, ownName);
    return this.find(isWhole ? name : name.replace(/::.*$/, ''));
  }

  isPackage(name) {
    const plain = unquote(name);
    return this.packages.has(plain) && !this.lookUp([], plain);
  }

  /** `(Student, Course) .. Enrolment`: the third class says more about the line between the other two. */
  relateToLine({ first, second, third }, line) {
    this.reader.lose(line, 'Mermaid has no association classes, so it is joined to both ends');
    for (const name of [first, second]) {
      this.relations.push({ from: this.findEnd(third), arrow: '..', to: this.findEnd(name) });
    }
  }

  /** `N1 .. Order`, where N1 is a note, is not a relation: it says what the note is about. */
  attachNote({ from, to }) {
    const isFromNote = this.notes.has(from);
    if (!isFromNote && !this.notes.has(to)) return false;
    const note = this.notes.get(isFromNote ? from : to);
    const other = isFromNote ? to : from;
    if (!this.notes.has(other)) note.targets.push(this.findEnd(other));
    return true;
  }

  addToLine(text) {
    if (!this.lastRelation) return false;
    this.lastRelation.note = stackTexts(this.lastRelation.note, text);
    return true;
  }

  addNote({ name, text, about }) {
    const target = about ? this.findEnd(about) : about === null && this.lastClass;
    const note = { text, targets: target ? [target] : [] };
    if (name) this.notes.set(name, note);
    else this.freeNotes.push(note);
  }

  toMermaid(settings) {
    const lines = heading('classDiagram', settings.title);
    if (settings.direction) lines.push(`  direction ${settings.direction}`);
    for (const [path, members] of this.byPackage()) lines.push(...packageLines(path, members));
    for (const relation of this.relations) lines.push(`  ${relationLine(relation)}`);
    for (const note of [...this.notes.values(), ...this.freeNotes]) lines.push(...noteLines(note));
    for (const { id, style } of this.classes.values()) {
      if (style) lines.push(`  style ${id} ${style}`);
    }
    return lines.join('\n');
  }

  byPackage() {
    const packages = new Map();
    for (const declared of this.classes.values()) {
      const path = declared.path.join('\n');
      if (!packages.has(path)) packages.set(path, { path: declared.path, members: [] });
      packages.get(path).members.push(declared);
    }
    return [...packages.values()].map(({ path, members }) => [this.namespaceId(path), members]);
  }

  // Mermaid 11 has no labels for namespaces, so the id is what the reader sees. The first part cannot be
  // the id of a class too, and packages with other names have to stay apart.
  namespaceId(path) {
    const ids = path.map((part, index) => {
      const names = index === 0 ? this.names : new Names();
      return names.readableIdFor(`package ${part}`, part);
    });
    return ids.join('.');
  }
}

function packageLines(path, members) {
  if (path === '') return members.flatMap((declared) => classLines(declared, '  '));
  return [`  namespace ${path} {`, ...members.flatMap((declared) => classLines(declared, '    ')), '  }'];
}

function classLines({ id, label, stereotypes, members }, indent) {
  const start = label === id ? `${indent}class ${id}` : `${indent}class ${id}["${label || NO_TEXT}"]`;
  // Mermaid draws only the first annotation, so they all go in one.
  const annotation = stereotypes.length > 0 ? [`<<${stereotypes.join(', ')}>>`] : [];
  const content = [...annotation, ...members];
  if (content.length === 0) return [start];
  return [`${start} {`, ...content.map((text) => `${indent}  ${text}`), `${indent}}`];
}

function relationLine({ from, fromCount, arrow, toCount, to, label, note }) {
  const parts = [from.id, countText(fromCount), arrow, countText(toCount), to.id].filter(Boolean);
  const text = stackTexts(label && toMermaidText(label), note);
  return text ? `${parts.join(' ')} : ${text}` : parts.join(' ');
}

function countText(count) {
  return count ? `"${toMermaidText(count)}"` : '';
}

function noteLines({ text, targets }) {
  if (targets.length === 0) return [`  note "${text}"`];
  return targets.map(({ id }) => `  note for ${id} "${text}"`);
}

/** `shop.Order<T>` is the class Order, with T, in the package shop. */
function splitName(written, separator) {
  if (written.startsWith('"')) return { path: [], name: unquote(written), generic: '' };
  const [, plain, generic] = written.match(/^([^<]*)(<.*>)?$/) ?? [null, written, ''];
  const parts = separator ? plain.split(separator).filter(Boolean) : [plain];
  return { path: parts.slice(0, -1), name: parts.at(-1) ?? plain, generic: generic ?? '' };
}

/** The names between the commas. The first comma of `Map<K, V>, Closeable` is part of a name. */
function splitOutsideGenerics(names) {
  const found = [''];
  let depth = 0;
  for (const character of names) {
    if (character === '<') depth += 1;
    if (character === '>') depth -= 1;
    if (character === ',' && depth === 0) found.push('');
    else found[found.length - 1] += character;
  }
  return found.map((name) => name.trim()).filter(Boolean);
}

export function readClass(reader) {
  const settings = {};
  const diagram = new ClassDiagram(reader);
  const memberRule = (name) => ({
    pattern: new RegExp(String.raw`^(?<name>${name})\s+:\s*(?<member>.+)$`, 'u'),
    read: (groups, line) => diagram.addMember(diagram.find(groups.name), { ...line, text: groups.member }),
  });
  reader.apply([
    ...commonRules(settings),
    ...noteRules({
      name: NAME, addNote: (note) => diagram.addNote(note), addToLine: (text) => diagram.addToLine(text),
    }),
    { pattern: /^set\s+(?:namespaceSeparator|separator)\s+(?<separator>\S+)$/i,
      read: ({ separator }) => { diagram.separator = separator.toLowerCase() === 'none' ? null : separator; } },
    { pattern: HIDE, read: (_, line) => reader.lose(line, 'nothing is hidden') },
    { pattern: DECLARATION, read: (groups, line) => diagram.declare(groups, line) },
    { pattern: /^together\s*\{$/i, read: () => diagram.scopes.push({ path: [], classesBefore: 0 }) },
    { pattern: PACKAGE, read: (groups, line) => diagram.openPackage(groups, line) },
    { pattern: /^\}$/, read: (_, line) => diagram.closeScope(line) },
    memberRule(FULL_NAME),
    { pattern: RELATION, read: (groups, line) => diagram.relate(groups, line) },
    { pattern: ASSOCIATION_CLASS, read: (groups, line) => diagram.relateToLine(groups, line) },
    memberRule(NAME),
  ]);
  return diagram.toMermaid(settings);
}
