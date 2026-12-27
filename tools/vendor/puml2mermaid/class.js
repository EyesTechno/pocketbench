// Class diagrams, and the object and entity diagrams that share their statements.

import {
  describeBody, hasSocket, hasStyle, NO_END, NO_READING_DIRECTION, relationPattern, relationTexts,
} from './arrow.js';
import { ClassNames } from './class-names.js';
import { boxStyle } from './colours.js';
import { commonRules, heading, HIDE } from './common.js';
import { Loops } from './loops.js';
import { readMember } from './members.js';
import { Names } from './names.js';
import { NOT_UNDERSTOOD, STYLING } from './reader.js';
import { noteRules } from './notes.js';
import { ADDRESS, COLOURS, HYPHENS, NO_ADDRESS, NO_MORE_DOTS, STEREOTYPE } from './patterns.js';
import {
  NO_TEXT, stackTexts, stereotypeTexts, toMermaidText, toPlainText, toUnderscoredText, unquote,
} from './text.js';

// A colon alone starts a label, but two are part of a name: shop::Order
const PLAIN_NAME = String.raw`\.?[\p{L}\p{N}_$@\\?](?:[\p{L}\p{N}_.$@\\/?]|::)*${NO_MORE_DOTS}${HYPHENS}`;
const GENERIC = String.raw`<[^-<>]+(?:<[^<>]*>[^<>]*)*>`;
const NAME = String.raw`"[^"]+"|${PLAIN_NAME}(?:${GENERIC})?`;
const NAME_WITH_PARAMETERS = new RegExp(`^(?<name>[^<]+)(?<generic>${GENERIC})$`);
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
  + String.raw`(?:\s+(?<first>${NAME}|${WORDS}))?(?:\s+as\s+(?<second>${NAME}))?${STEREOTYPES}`
  + String.raw`${ADDRESS}(?<colours>${COLOURS})\s*\{(?<empty>\s*\})?$`,
  'iu',
);

// These say how the package looks, and PlantUML does not write them.
const PACKAGE_SHAPE = /^\s*<<\s*(?:node|rectangle|folder|frame|cloud|database)\s*>>$/i;

// In a map, `key *--> Order` is a line from the key to another object.
const MAP_ENTRY = new RegExp(String.raw`^(?<key>.+?)(?<!\s)\s*\*-+>\s*(?<to>${NAME})$`, 'u');

// In `shop::Order::total` the last name is the member.
const MEMBER = /::(?:(?!::).)*$/;
const NO_MEMBER = 'Mermaid joins the whole class, and not one of its members';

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
    this.classNames = new ClassNames();
    this.classes = this.classNames.classes;
    this.scopes = [];
    // Where each part of the name of a package was first written.
    this.packageLines = new Map();
    // What is read in the packages that have an alias.
    this.packageLabels = new Map();
    this.relations = [];
    this.loops = new Loops(reader);
    this.notes = new Map();
    this.freeNotes = [];
    this.lastClass = null;
    this.lastRelation = null;
  }

  get path() {
    const start = this.scopes.findLastIndex((scope) => scope.isComplete);
    return this.scopes.slice(Math.max(start, 0)).flatMap((scope) => scope.path);
  }

  /** The class that a line, a note or a member is about. It is created on its first use. */
  find(written) {
    return this.lookUp(written) ?? this.findDeclared(written);
  }

  lookUp(written) {
    return this.classNames.findClass(this.classNames.locate(written, this.path));
  }

  /** The class that is declared here, although there is another with the same name in another package. */
  findDeclared(written) {
    const place = this.classNames.locate(written, this.path);
    return this.classes.get(place.fullName) ?? this.create(place);
  }

  create(place) {
    const { path, name, generic } = place;
    this.reader.checkDepth(path);
    const created = {
      id: this.names.idFor([...path, name].join('.')),
      label: labelText(name + generic),
      parameters: parametersText(generic),
      path,
      stereotypes: [],
      members: [],
    };
    this.rememberPackage(path, this.reader.current);
    this.classNames.addClass(place, created);
    return created;
  }

  declare(groups, line) {
    const { keyword, first, second, generic, stereotypes, parents, interfaces, body, inline } = groups;
    // Both `"Long name" as X` and `X as "Long name"` are valid.
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const declared = this.findDeclared(isLabelFirst ? second : first);
    const label = isLabelFirst || second === undefined ? first : second;
    // The name of an object is underlined in UML, as in `object "__cart : Cart__" as C`.
    const isObject = /^(?:object|map)$/i.test(keyword);
    if (isObject && label.startsWith('"')) declared.label = toMermaidText(unquote(label));
    else if (second !== undefined) declared.label = labelText(unquote(label));
    if (generic) this.setParameters(declared, parametersText(generic));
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
    for (const text of [own, ...stereotypeTexts(written)]) {
      if (text && !declared.stereotypes.includes(text)) declared.stereotypes.push(text);
    }
  }

  addParents(declared, names, arrow) {
    for (const name of splitOutsideGenerics(names ?? '')) {
      this.relations.push({ from: declared, arrow, to: this.findDeclared(name) });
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
    const { text, problem } = readMember(line.text);
    if (text) declared.members.push(text);
    if (problem) this.reader.lose(line, problem);
  }

  openPackage(groups, line) {
    this.loseLooks(groups, line);
    const scope = this.readPackageName(groups);
    this.rememberPackage(scope.path, line);
    this.scopes.push({ ...scope, classesBefore: this.classes.size });
    this.reader.checkDepth(this.scopes);
    this.reader.checkDepth(this.path);
    this.classNames.addPackage(this.path);
    if (groups.empty) this.closeScope(line);
  }

  /** The path of a package and if it is complete, or if it goes inside the package around it. */
  readPackageName({ keyword, first, second }) {
    if (second !== undefined) {
      const isAliasSecond = !second.startsWith('"');
      const alias = unquote(isAliasSecond ? second : first);
      const label = toPlainText(unquote(isAliasSecond ? first : second));
      this.packageLabels.set([...this.path, alias].join('.'), label);
      return { path: [alias], isComplete: false };
    }
    const name = unquote(first ?? keyword);
    // Dots in a namespace are levels, as in Java. In quotes they are part of the text.
    const isPlain = !first?.startsWith('"');
    const parts = this.classNames.split(name);
    const isComplete = parts.length > 1 && parts[0] === this.path[0];
    return { path: (isPlain || isComplete ? parts : [name]).map(toPlainText), isComplete };
  }

  loseLooks({ stereotypes, colours, address }, line) {
    const isShape = PACKAGE_SHAPE.test(stereotypes);
    if (colours || isShape) this.reader.lose(line, STYLING);
    if (stereotypes && !isShape) this.reader.lose(line, 'Mermaid has no stereotypes for packages');
    if (address) this.reader.lose(line, NO_ADDRESS);
  }

  rememberPackage(path, line) {
    for (const part of path) {
      if (!this.packageLines.has(part)) this.packageLines.set(part, line);
    }
  }

  closeScope(line) {
    const scope = this.scopes.pop();
    if (!scope) this.reader.lose(line, 'there is nothing to close');
    // A diagram with packages and no classes is better as a flowchart, which can draw them.
    else if (this.classes.size === 0) this.reader.lose(line, NOT_UNDERSTOOD);
    else if (this.classes.size === scope.classesBefore) this.loseEmpty(scope, line);
  }

  loseEmpty({ path }, line) {
    if (path.length === 0) return;
    const label = this.packageLabel([...this.path, ...path]);
    this.reader.lose(line, `the package ${label} has no new classes, so it is not drawn`);
  }

  packageLabel(path) {
    return this.packageLabels.get(path.join('.')) ?? path.at(-1);
  }

  relate(groups, line) {
    const { left = '', body, right = '' } = groups;
    const { isDotted, isHidden } = describeBody(body);
    if (this.attachNote(groups, line)) {
      if (groups.label) this.reader.lose(line, 'Mermaid has no text on the line of a note');
      return;
    }
    const names = [groups.from, groups.to].map((name) => this.withoutMember(name));
    if (names.some((name) => this.isPackage(name))) {
      this.reader.lose(line, 'Mermaid cannot join packages in a class diagram');
      return;
    }
    const [from, to] = names.map((name) => this.find(name));
    this.lastRelation = null;
    if (isHidden) return;
    if (names[0] !== groups.from || names[1] !== groups.to) this.reader.lose(line, NO_MEMBER);
    this.loops.add(from, to, line);
    if (hasStyle(groups)) this.reader.lose(line, STYLING);
    const fromHead = LEFT_HEADS[left] ?? '';
    const toHead = RIGHT_HEADS[right] ?? '';
    const { fromCount, words, toCount, hasDirection } = relationTexts(groups);
    if (hasDirection) this.reader.lose(line, NO_READING_DIRECTION);
    this.lastRelation = {
      from,
      fromCount: fromCount ?? COUNTS[left],
      arrow: `${fromHead}${isDotted ? '..' : '--'}${toHead}`,
      toCount: toCount ?? COUNTS[right],
      to,
      label: words,
    };
    this.relations.push(this.lastRelation);
    const isLost = (left && !fromHead && !COUNTS[left]) || (right && !toHead && !COUNTS[right]);
    if (isLost || hasSocket(groups)) this.reader.lose(line, NO_END);
  }

  /** In `Order::total --> Price` the line starts at a member of the class Order. */
  withoutMember(name) {
    const isWhole = this.classNames.separator === '::' || name.startsWith('"') || this.lookUp(name);
    return isWhole ? name : name.replace(MEMBER, '');
  }

  isPackage(name) {
    return this.classNames.isPackage(this.classNames.locate(name, this.path), this.path);
  }

  /** `(Student, Course) .. Enrolment`: the third class says more about the line between the other two. */
  relateToLine({ first, second, third }, line) {
    this.reader.lose(line, 'Mermaid has no association classes, so it is joined to both ends');
    for (const name of [first, second]) {
      this.relations.push({ from: this.find(third), arrow: '..', to: this.find(name) });
    }
  }

  /** `N1 .. Order`, where N1 is a note, is not a relation: it says what the note is about. */
  attachNote({ from, to }, line) {
    const isFromNote = this.notes.has(from);
    if (!isFromNote && !this.notes.has(to)) return false;
    const note = this.notes.get(isFromNote ? from : to);
    note.targets.push(...this.noteTargets(isFromNote ? to : from, line));
    return true;
  }

  /** The class that a note is about, if Mermaid can join them. */
  noteTargets(written, line) {
    const name = this.withoutMember(written);
    if (this.notes.has(name) || this.isPackage(name)) {
      this.reader.lose(line, 'Mermaid can only join a note to a class');
      return [];
    }
    if (name !== written) this.reader.lose(line, NO_MEMBER);
    return [this.find(name)];
  }

  addToLine(text) {
    if (!this.lastRelation) return false;
    this.lastRelation.note = stackTexts(this.lastRelation.note, text);
    return true;
  }

  addNote({ name, text, about, line }) {
    const note = { text, targets: [] };
    if (about) note.targets = this.noteTargets(about, line);
    else if (about === null && this.lastClass) note.targets = [this.lastClass];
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
      const label = this.packageLabel(path.slice(0, index + 1));
      const id = names.readableIdFor(`package ${part}`, label);
      if (id !== label.normalize('NFC')) this.loseName(part, id);
      return id;
    });
    return ids.join('.');
  }

  /** Once for each name, because a package is written again for each one inside it. */
  loseName(part, id) {
    const line = this.packageLines.get(part);
    if (!line) return;
    this.reader.lose(line, `Mermaid 11 has no labels for packages, so this one is drawn as ${id}`);
    this.packageLines.delete(part);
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

/** The name of a class and its parameters, as in `Shop` and `Box<T>`. */
function labelText(written) {
  const { name, generic } = written.match(NAME_WITH_PARAMETERS)?.groups ?? { name: written, generic: '' };
  return toUnderscoredText(name) + parametersText(generic);
}

/** `<T extends Set<S>>`. Its inside is a text of its own, because at the end of a text `<S>` is not markup. */
function parametersText(generic) {
  return generic ? `${toMermaidText('<')}${toMermaidText(generic.slice(1, -1))}${toMermaidText('>')}` : '';
}

function relationLine({ from, fromCount, arrow, toCount, to, label, note }) {
  const parts = [from.id, countText(fromCount), arrow, countText(toCount), to.id].filter(Boolean);
  const text = stackTexts(label && toUnderscoredText(label), note);
  return text ? `${parts.join(' ')} : ${text}` : parts.join(' ');
}

function countText(count) {
  return count ? `"${toMermaidText(count)}"` : '';
}

function noteLines({ text, targets }) {
  if (targets.length === 0) return [`  note "${text}"`];
  return targets.map(({ id }) => `  note for ${id} "${text}"`);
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
      read: ({ separator }) => diagram.classNames.setSeparator(separator) },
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
