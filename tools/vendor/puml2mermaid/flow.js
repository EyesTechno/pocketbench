// Component, deployment and use case diagrams. Mermaid has none of them, so they become flowcharts.

import { describeBody, relationPattern, relationText } from './arrow.js';
import { boxStyle, lineStyle } from './colours.js';
import { commonRules, HIDE } from './common.js';
import { linkLine, SHAPES, writeFlowchart } from './flowchart.js';
import { Names } from './names.js';
import { noteRules } from './notes.js';
import { ADDRESS, COLOURS, HYPHENS, NO_ADDRESS, NO_MORE_DOTS, STEREOTYPE } from './patterns.js';
import { asOneText, stackTexts, toMermaidText, unquote, withoutSpot } from './text.js';

const OTHER_KINDS = [
  'action', 'agent', 'artifact', 'boundary', 'component', 'control', 'entity', 'file', 'folder', 'frame', 'label',
  'node', 'package', 'port', 'portin', 'portout', 'process', 'rectangle',
];
const KIND = [...Object.keys(SHAPES), ...OTHER_KINDS].sort((one, other) => other.length - one.length).join('|');

const PLAIN_NAME = String.raw`[\p{L}\p{N}_][\p{L}\p{N}_.$/]*${NO_MORE_DOTS}${HYPHENS}`;
const COMPONENT = String.raw`\[[^\]*][^\]]*\]`;
const USE_CASE = String.raw`\((?!\))[^()]*(?:\([^()]*\)[^()]*)*\)`;
const ACTOR = ':[^:]+:';
const INTERFACE = String.raw`\(\)\s*(?:"[^"]+"|${PLAIN_NAME})`;
const SHORT_FORM = `${INTERFACE}|${COMPONENT}|${USE_CASE}|${ACTOR}`;
const NAME = `${SHORT_FORM}|"[^"]+"|${PLAIN_NAME}`;

const STEREOTYPES = String.raw`(?<stereotypes>(?:\s*${STEREOTYPE})*)(?:\s*\$\w+)*${ADDRESS}`;
const ENDING = String.raw`${STEREOTYPES}(?<colours>${COLOURS})\s*(?<open>\{(?<empty>\s*\})?|\[(?<long>[^\]]*)\]?)?$`;
const DECLARATION = new RegExp(
  String.raw`^(?<kind>${KIND})/?\s+(?<first>${NAME})(?<early>(?:\s*${STEREOTYPE})*)(?!\s*<<)`
  + String.raw`(?:\s+as\s+(?<second>${NAME}))?${ENDING}`,
  'iu',
);
const SHORT_DECLARATION = new RegExp(
  String.raw`^(?<first>${SHORT_FORM}|"[^"]+")(?:\s+as\s+(?<second>${NAME}))?${ENDING}`, 'iu');
const ALIAS_DECLARATION = new RegExp(
  String.raw`^(?<second>${PLAIN_NAME})\s+as\s+(?<first>${SHORT_FORM})${ENDING}`, 'iu');
const NAMELESS_CONTAINER = new RegExp(String.raw`^(?<kind>${KIND})${ENDING}`, 'iu');

class FlowDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.things = new Map();
    this.root = { children: [] };
    this.scopes = [this.root];
    this.links = [];
    this.last = null;
    this.lastLink = null;
    this.noteCount = 0;
  }

  add(key, kind, label) {
    const thing = { id: this.names.idFor(key), kind, label, children: [], isContainer: false };
    this.things.set(key, thing);
    this.scopes.at(-1).children.push(thing);
    return thing;
  }

  /** The thing with this name, which is created on its first use. */
  find(written) {
    const { kind, name } = readName(written);
    return this.things.get(name) ?? this.add(name, kind, toMermaidText(name));
  }

  declare(groups, line) {
    const { kind, first, second, early = '', stereotypes = '', open, empty, long } = groups;
    // Both `"Long name" as X` and `X as "Long name"` are valid.
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const written = readName(isLabelFirst ? second : first);
    const label = second === undefined ? written : readName(isLabelFirst ? first : second);
    const thing = this.things.get(written.name) ?? this.add(written.name, written.kind, '');
    thing.kind = kind?.toLowerCase() ?? (label.kind || written.kind);
    thing.label = stackTexts(toMermaidText(label.name), ...stereotypeTexts(early + stereotypes));
    this.last = thing;
    this.decorate(thing, groups, line);
    if (long !== undefined) thing.label = this.readLongLabel(long, line);
    else if (open && !empty) this.openContainer(thing);
  }

  readLongLabel(start, line) {
    if (line.text.endsWith(']')) return toMermaidText(start);
    const lines = this.reader.takeThrough(/\]$/);
    const text = asOneText([{ text: start }, ...lines]);
    return toMermaidText(text.replace(/\]$/, ''));
  }

  decorate(thing, { colours, address }, line) {
    thing.style = boxStyle(colours, line, this.reader) || thing.style;
    if (address) this.reader.lose(line, NO_ADDRESS);
  }

  openContainer(thing) {
    thing.isContainer = true;
    this.scopes.push(thing);
    this.reader.checkDepth(this.scopes);
  }

  openNameless(groups, line) {
    const { kind, open } = groups;
    if (!open?.startsWith('{')) {
      this.reader.lose(line, 'not understood');
      return;
    }
    const container = this.add(`${kind} ${line.number}`, kind.toLowerCase(), toMermaidText(kind));
    this.decorate(container, groups, line);
    this.openContainer(container);
  }

  close(line) {
    if (this.scopes.length > 1) this.scopes.pop();
    else this.reader.lose(line, 'there is nothing to close');
  }

  relate(groups, line) {
    const { from, fromCount, left = '', body, right = '', toCount, to } = groups;
    const start = this.find(from);
    const end = this.find(to);
    const { isDotted, isThick, isHidden } = describeBody(body);
    this.lastLink = null;
    if (isHidden) return;
    const texts = [fromCount, relationText(groups), toCount].filter(Boolean).map(toMermaidText);
    // A flowchart cannot have an arrow only at the start, so the line is written from the other side.
    const isReversed = isHead(left) && !isHead(right);
    const hasStart = isHead(left) && isHead(right);
    const hasEnd = isHead(left) || isHead(right);
    this.lastLink = {
      from: isReversed ? end : start,
      to: isReversed ? start : end,
      line: linkLine({ isDotted, isThick, hasStart, hasEnd }),
      label: texts.join(' '),
      style: lineStyle(body, groups.colours || groups.lastColours, line, this.reader),
    };
    this.links.push(this.lastLink);
  }

  addToLine(text) {
    if (!this.lastLink) return false;
    this.lastLink.label = stackTexts(this.lastLink.label, text);
    return true;
  }

  addNote({ name, text, about }) {
    const target = about ? this.find(about) : about === null && this.last;
    this.noteCount += 1;
    const note = this.add(name ?? `note ${this.noteCount}`, 'note', text);
    if (target) this.links.push({ from: note, to: target, line: '-.-', label: '' });
  }
}

/** `[Shop]`, `(Buy)`, `:User:` and `() Api` say with their brackets what they are. */
function readName(written) {
  if (written.startsWith('()')) return { kind: 'interface', name: unquote(written.slice(2).trim()) };
  if (written.startsWith('[')) return { kind: 'component', name: written.slice(1, -1).trim() };
  if (written.startsWith('(')) return { kind: 'usecase', name: written.slice(1, -1).trim() };
  if (written.startsWith(':')) return { kind: 'actor', name: written.slice(1, -1).trim() };
  return { kind: '', name: unquote(written) };
}

function stereotypeTexts(stereotypes) {
  return [...stereotypes.matchAll(/<<(.*?)>>/g)]
    .map((match) => toMermaidText(withoutSpot(match[1])))
    .filter(Boolean)
    .map((text) => `«${text}»`);
}

function isHead(end) {
  return /[<>*^#+]|^o$|^x$/.test(end);
}

export function readFlow(reader) {
  const settings = {};
  const diagram = new FlowDiagram(reader);
  const declare = (groups, line) => diagram.declare(groups, line);
  reader.apply([
    ...commonRules(settings),
    ...noteRules({
      name: NAME, addNote: (note) => diagram.addNote(note), addToLine: (text) => diagram.addToLine(text),
    }),
    { pattern: HIDE, read: (_, line) => reader.lose(line, 'nothing is hidden') },
    // The names of components are written whole here, with their dots.
    { pattern: /^set\s+(?:namespaceSeparator|separator)\b/i, read: () => {} },
    { pattern: DECLARATION, read: declare },
    { pattern: SHORT_DECLARATION, read: declare },
    { pattern: ALIAS_DECLARATION, read: declare },
    { pattern: /^together\s*\{$/i, read: () => diagram.scopes.push(diagram.scopes.at(-1)) },
    { pattern: NAMELESS_CONTAINER, read: (groups, line) => diagram.openNameless(groups, line) },
    { pattern: /^\}$/, read: (_, line) => diagram.close(line) },
    { pattern: relationPattern(NAME), read: (groups, line) => diagram.relate(groups, line) },
  ]);
  return writeFlowchart(diagram.root.children, diagram.links, settings);
}
