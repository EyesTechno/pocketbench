// Mind maps and work breakdowns, which are written as lists: `* Shop`, `** Orders`, `*** Pay`. Mermaid has mind maps,
// but only with one root and without some symbols. The other mind maps and the breakdowns become flowcharts.

import { boxStyle } from './colours.js';
import { commonRules, HIDE } from './common.js';
import { linkLine, writeFlowchart } from './flowchart.js';
import { STYLING } from './reader.js';
import { asOneText, toMindMapText, toMermaidText, unquote } from './text.js';

const COLOUR = String.raw`(?:\[(?<colour>#[\w#\\/|-]+)\])?`;
// `**_ Orders` has no box, and in a work breakdown `**< Orders` is on the left and `**(o) Orders` has a name.
const MIND_MAP_START = String.raw`^(?<marks>[*#]+|[-+]+)${COLOUR}(?<isPlain>_)?`;
const SIDE = String.raw`(?:[<>](?=[\s[(:]))?`;
const BREAKDOWN_START =
  String.raw`^(?<marks>#+|[-+*]+)(?<isPlain>_)?${SIDE}${COLOUR}${SIDE}(?:\((?<name>[\p{L}\p{N}_]+)\))?`;
const STEREOTYPE_END = String.raw`(?<stereotype><<[^<>]*>>)?$`;
const BLOCK_END = /;(?:\s*<<[^<>]*>>)?$/;
const NAMED = /^(?<text>"[^"]*")\s+as\s+(?<name>[\p{L}\p{N}_]+)$/u;
const ARROW = /^(?<from>[\p{L}\p{N}_]+)\s*(?<body>[-.]+)>\s*(?<to>[\p{L}\p{N}_]+)(?:\s+(?<colour>#\w+))?$/u;

class Tree {
  constructor(reader, { hasSides }) {
    this.reader = reader;
    this.hasSides = hasSides;
    this.roots = [];
    this.sides = { left: [], right: [] };
    this.side = 'right';
    this.names = new Map();
    this.arrows = [];
    this.count = 0;
  }

  add({ marks, colour, isPlain, name, stereotype }, text, line) {
    this.count += 1;
    const node = { id: `n${this.count}`, text, style: boxStyle(colour, line, this.reader), line, children: [] };
    if (isPlain || stereotype) this.reader.lose(line, STYLING);
    if (name) this.names.set(name, node);
    this.place(node, this.levelOf(marks, line.indent), this.sideOf(marks));
  }

  /** The number of marks. If there is only one, its level is in the spaces that it has more than the first line. */
  levelOf(marks, indent) {
    this.firstIndent ??= indent;
    return marks.length > 1 ? marks.length : 1 + Math.max(0, indent - this.firstIndent);
  }

  /** In a mind map `++` is on the right and `--` on the left, and each side goes on from its own last line. */
  sideOf(marks) {
    if (!this.hasSides) return this.side;
    if (marks.includes('-')) return 'left';
    return marks.includes('+') ? 'right' : this.side;
  }

  place(node, level, side) {
    const above = this.sides[side].findLast((one) => one.level < level);
    if (!above) {
      this.roots.push(node);
      this.sides = { left: [{ node, level }], right: [{ node, level }] };
      return;
    }
    above.node.children.push(node);
    const open = this.sides[side];
    this.sides[side] = [...open.slice(0, open.indexOf(above) + 1), { node, level }];
    this.reader.checkDepth(this.sides[side]);
  }

  addArrow({ from, body, to, colour }, line) {
    const ends = [from, to].map((name) => this.names.get(name));
    if (ends.includes(undefined)) {
      this.reader.lose(line, 'there is nothing with that name');
      return;
    }
    if (colour) this.reader.lose(line, STYLING);
    this.arrows.push({ from: ends[0], to: ends[1], line: linkLine({ isDotted: body.includes('.'), hasEnd: true }) });
  }

  canBeMindMap() {
    return this.roots.length === 1 && nodesUnder(this.roots[0]).every(({ text }) => toMindMapText(text) !== null);
  }

  toMindMap() {
    const [root] = this.roots;
    const reported = new Set(this.reader.losses.map(({ line }) => line));
    for (const { style, line } of nodesUnder(root)) {
      if (style && !reported.has(line.number)) this.reader.lose(line, STYLING);
    }
    return ['mindmap', ...mindMapLines(root, 1)].join('\n');
  }

  toFlowchart(settings) {
    const nodes = this.roots.flatMap(nodesUnder);
    const things = nodes.map(({ id, text, style }) => {
      return { id, kind: 'card', label: toMermaidText(text), style, children: [], isContainer: false };
    });
    const line = linkLine({});
    const links = nodes.flatMap((node) => node.children.map((child) => ({ from: node, to: child, line })));
    return writeFlowchart(things, [...links, ...this.arrows], settings);
  }
}

function nodesUnder(node) {
  return [node, ...node.children.flatMap(nodesUnder)];
}

function mindMapLines({ id, text, children }, depth) {
  const line = `${'  '.repeat(depth)}${id}("${toMindMapText(text)}")`;
  return [line, ...children.flatMap((child) => mindMapLines(child, depth + 1))];
}

/** `**:Orders` goes on in the next lines, up to the one that ends in a semicolon. */
function blockRule(tree, start) {
  return {
    pattern: new RegExp(`${start}:(?<text>.*)$`, 'u'),
    isFor: ({ text }) => !BLOCK_END.test(text),
    read: (groups, line, reader) => {
      const written = asOneText([{ text: groups.text }, ...reader.takeThrough(BLOCK_END)]);
      const [end] = written.match(BLOCK_END) ?? [''];
      const text = written.slice(0, written.length - end.length);
      tree.add({ ...groups, stereotype: end.slice(1) }, text, line);
    },
  };
}

function lineRule(tree, start) {
  return {
    pattern: new RegExp(String.raw`${start}(?<text>.*?)${STEREOTYPE_END}`, 'u'),
    read: (groups, line) => {
      const text = groups.text.trim();
      const named = text.match(NAMED)?.groups;
      tree.add({ ...groups, name: groups.name ?? named?.name }, named ? unquote(named.text) : text, line);
    },
  };
}

/** @param start the pattern of what goes before the text of an item */
function treeRules(tree, start, settings) {
  return [
    ...commonRules(settings),
    { pattern: HIDE, read: (_, line, reader) => reader.lose(line, STYLING) },
    blockRule(tree, start),
    lineRule(tree, start),
  ];
}

export function readMindMap(reader) {
  const settings = {};
  const tree = new Tree(reader, { hasSides: true });
  reader.apply([
    ...treeRules(tree, MIND_MAP_START, settings),
    { pattern: /^(?<side>left|right) side$/i, read: ({ side }) => { tree.side = side.toLowerCase(); } },
  ]);
  if (tree.roots.length === 0) return '';
  if (!tree.canBeMindMap()) return tree.toFlowchart({ direction: 'LR', ...settings });
  const title = reader.understood.find(({ text }) => /^title\b/i.test(text));
  if (title) reader.lose(title, 'the mind maps of Mermaid have no title');
  return tree.toMindMap();
}

export function readBreakdown(reader) {
  const settings = {};
  const tree = new Tree(reader, { hasSides: false });
  reader.apply([
    ...treeRules(tree, BREAKDOWN_START, settings),
    { pattern: ARROW, read: (groups, line) => tree.addArrow(groups, line) },
  ]);
  return tree.roots.length === 0 ? '' : tree.toFlowchart(settings);
}
