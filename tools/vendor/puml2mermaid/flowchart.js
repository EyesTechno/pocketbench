// Writes the Mermaid flowcharts, which component, deployment, use case and activity diagrams become.
// A thing is { id, kind, label, children, isContainer, style }, and a link is { from, to, line, label, style }.

import { heading } from './common.js';

// The brackets that draw each thing. The rest are rectangles.
export const SHAPES = {
  actor: ['((', '))'], person: ['((', '))'], usecase: ['([', '])'], interface: ['((', '))'], circle: ['((', '))'],
  database: ['[(', ')]'], storage: ['[(', ')]'], queue: ['[[', ']]'], collections: ['[[', ']]'], stack: ['[[', ']]'],
  cloud: ['(', ')'], card: ['(', ')'], hexagon: ['{{', '}}'],
};
const ACTIVITY_SHAPES = {
  action: ['(', ')'], decision: ['{', '}'], connector: ['((', '))'], procedure: ['[[', ']]'], signal: ['[/', '/]'],
};
const RECTANGLE = ['[', ']'];
// These have no text. Mermaid draws them since 11.3.
const SYMBOLS = { start: 'sm-circ', stop: 'fr-circ', end: 'cross-circ', bar: 'fork' };

export function writeFlowchart(things, links, settings, shapes = SHAPES) {
  const type = `flowchart ${settings.direction ?? 'TB'}`;
  const lines = [...heading(type, settings.title), ...things.flatMap((thing) => thingLines(thing, shapes, 1))];
  for (const { from, to, line, label } of links) {
    const text = label ? `|"${label}"|` : '';
    lines.push(`  ${from.id} ${line}${text} ${to.id}`);
  }
  return [...lines, ...things.flatMap(thingStyles), ...linkStyles(links)].join('\n');
}

function thingStyles({ id, style, children }) {
  return [...(style ? [`  style ${id} ${style}`] : []), ...children.flatMap(thingStyles)];
}

function linkStyles(links) {
  return links.flatMap(({ style }, index) => (style ? [`  linkStyle ${index} ${style}`] : []));
}

export function writeActivity(things, links, settings) {
  return writeFlowchart(things, links, settings, ACTIVITY_SHAPES);
}

/** The things without the groups that have nothing inside, which Mermaid would draw as one more step. */
export function withoutEmpty(things, reader) {
  const kept = [];
  for (const thing of things) {
    const children = withoutEmpty(thing.children, reader);
    if (thing.isContainer && children.length === 0) reader.lose(thing.line, 'it is empty, so it is not drawn');
    else kept.push({ ...thing, children });
  }
  return kept;
}

function thingLines(thing, shapes, depth) {
  const indent = '  '.repeat(depth);
  if (thing.isContainer && thing.children.length > 0) {
    const inside = thing.children.flatMap((child) => thingLines(child, shapes, depth + 1));
    // Mermaid 11 has room for only one line, and the others would be behind the first box.
    const title = thing.label.replace(/(?:<br\/>)+/g, ' ');
    return [`${indent}subgraph ${thing.id}["${title}"]`, ...inside, `${indent}end`];
  }
  if (SYMBOLS[thing.kind]) return [`${indent}${thing.id}@{ shape: ${SYMBOLS[thing.kind]} }`];
  const [start, end] = shapes[thing.kind] ?? RECTANGLE;
  return [`${indent}${thing.id}${start}"${thing.label || ' '}"${end}`];
}

export function linkLine({ isDotted, isThick, hasStart, hasEnd }) {
  const start = hasStart ? '<' : '';
  if (isDotted) return hasEnd ? `${start}-.->` : '-.-';
  if (isThick) return hasEnd ? `${start}==>` : '===';
  return hasEnd ? `${start}-->` : '---';
}
