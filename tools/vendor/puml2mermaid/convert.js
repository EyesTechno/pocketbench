// Chooses the kind of each diagram and converts it.

import { ACTIVITY_LINE, readActivity } from './activity.js';
import { readClass } from './class.js';
import { readFlow } from './flow.js';
import { OLD_ACTIVITY_LINE, readOldActivity } from './old-activity.js';
import { ADDRESS_HINT, ADDRESS_URL, ADDRESS_WORDS, NO_ADDRESS } from './patterns.js';
import { preprocess } from './preprocess.js';
import { MOST_BLOCKS_INSIDE, NOT_UNDERSTOOD, Reader, TooDeep } from './reader.js';
import { isMermaid, isPlantUml } from './recognise.js';
import { readSequence } from './sequence.js';
import { findDiagrams } from './source.js';
import { readState } from './state.js';
import { readBreakdown, readMindMap } from './tree.js';

// PlantUML does not ask for the kind either: it takes the first one that understands every line, in this order.
const KINDS = [
  { kind: 'sequence', read: readSequence },
  { kind: 'class', read: readClass },
  { kind: 'component', read: readFlow },
  { kind: 'state', read: readState },
  { kind: 'activity', read: readActivity, needs: ACTIVITY_LINE },
];
// Only this syntax has (*). The others would take it for the name of something.
const OLD_ACTIVITY = { kind: 'activity', read: readOldActivity, needs: OLD_ACTIVITY_LINE };
// These have a tag of their own, such as @startmindmap.
const KINDS_WITH_TAG = new Map([
  ['mindmap', { kind: 'mindmap', read: readMindMap }],
  ['wbs', { kind: 'wbs', read: readBreakdown }],
]);

// `[[https://example.com the shop]]`, where only the words are kept, and `<img:shop.png>`.
const ADDRESS_WITH_WORDS = new RegExp(String.raw`\[\[${ADDRESS_URL}${ADDRESS_HINT}\s+(?=[^\]\s])${ADDRESS_WORDS}\]\]`);
const LOST_IN_TEXTS = [
  { pattern: ADDRESS_WITH_WORDS, reason: NO_ADDRESS },
  { pattern: /<img\b[^<>]*>/i, reason: 'the picture is not kept' },
  { pattern: /<(?:math|latex)>/i, reason: 'the formula is not drawn, and its code is written' },
];
const WORTH_IT = 0.5;
const NOTHING_TO_DRAW = 'there is nothing to draw';
const TOO_DEEP = `it has more than ${MOST_BLOCKS_INSIDE} blocks inside each other`;
const NOT_RECOGNISED =
  'this text is not recognised as PlantUML. If it is, write @startuml before it and @enduml after it';

/**
 * @param readInclude reads the files that a diagram includes, as in includesOf(). Without it they are not read.
 * @param isDeclared says that the text is PlantUML, although it has no `@startuml`
 * @returns {{ kind: string, mermaid?: string, losses?: object[], problem?: string }[]}
 */
export function convert(text, { readInclude, isDeclared = false } = {}) {
  return findDiagrams(text).map((diagram) => {
    return convertDiagram({ ...diagram, isDeclared: isDeclared || diagram.isDeclared }, readInclude);
  });
}

function convertDiagram({ tag, isDeclared, lines: written }, readInclude) {
  if (tag !== 'uml' && !KINDS_WITH_TAG.has(tag)) {
    return { kind: tag, problem: `@start${tag} diagrams are not supported yet` };
  }
  if (isMermaid(written)) return { kind: 'unknown', problem: 'this diagram is already in Mermaid' };
  const { lines, losses, problem } = preprocess(written, readInclude);
  if (problem) return { kind: 'unknown', problem };
  if (lines.length === 0) return { kind: 'unknown', problem: NOTHING_TO_DRAW };
  const results = possibleKinds(tag, lines).map(({ kind, read }) => attempt(kind, read, lines));
  const best = results.reduce((chosen, result) => (result.unknown < chosen.unknown ? result : chosen));
  if (!isDeclared && !isPlantUml(lines, best)) return { kind: 'unknown', problem: NOT_RECOGNISED };
  if (best.unknown > lines.length * WORTH_IT) {
    const isTooDeep = results.some((result) => result.isTooDeep);
    return { kind: 'unknown', problem: isTooDeep ? TOO_DEEP : 'this kind of diagram is not supported yet' };
  }
  if (!best.mermaid) return { kind: best.kind, problem: NOTHING_TO_DRAW };
  const all = [...losses, ...best.losses];
  return { kind: best.kind, mermaid: best.mermaid, losses: inOrder([...all, ...lostInTexts(lines, all)]) };
}

function possibleKinds(tag, lines) {
  if (KINDS_WITH_TAG.has(tag)) return [KINDS_WITH_TAG.get(tag)];
  const isPossible = ({ needs }) => !needs || lines.some((line) => needs.test(line.text));
  return isPossible(OLD_ACTIVITY) ? [OLD_ACTIVITY] : KINDS.filter(isPossible);
}

/** What the readers leave out of a text without saying it, in the lines that they understood. */
function lostInTexts(lines, losses) {
  const reported = new Set(losses.map(({ line, reason }) => `${line} ${reason}`));
  return lines.flatMap(({ number, text }) => {
    if (reported.has(`${number} ${NOT_UNDERSTOOD}`)) return [];
    const reasons = LOST_IN_TEXTS.filter(({ pattern }) => pattern.test(text)).map(({ reason }) => reason);
    const missing = reasons.filter((reason) => !reported.has(`${number} ${reason}`));
    return missing.map((reason) => ({ line: number, text, reason }));
  });
}

function inOrder(losses) {
  return losses.sort((one, other) => one.line - other.line);
}

function attempt(kind, read, lines) {
  const reader = new Reader(lines);
  try {
    const mermaid = read(reader);
    const unknown = reader.losses.filter((loss) => loss.reason === NOT_UNDERSTOOD).length;
    return { kind, mermaid, losses: reader.losses, understood: reader.understood, unknown };
  } catch (error) {
    if (!(error instanceof TooDeep)) throw error;
    return { kind, isTooDeep: true, understood: reader.understood, unknown: Infinity };
  }
}
