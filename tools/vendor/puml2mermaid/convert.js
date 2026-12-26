// Chooses the kind of each diagram and converts it.

import { ACTIVITY_LINE, readActivity } from './activity.js';
import { readClass } from './class.js';
import { readFlow } from './flow.js';
import { NO_ADDRESS } from './patterns.js';
import { preprocess } from './preprocess.js';
import { NOT_UNDERSTOOD, Reader } from './reader.js';
import { readSequence } from './sequence.js';
import { findDiagrams } from './source.js';
import { readState } from './state.js';

// PlantUML does not ask for the kind either: it takes the first one that understands every line, in this order.
const KINDS = [
  { kind: 'sequence', read: readSequence },
  { kind: 'class', read: readClass },
  { kind: 'component', read: readFlow },
  { kind: 'state', read: readState },
  { kind: 'activity', read: readActivity, needs: ACTIVITY_LINE },
];

// The old syntax of activity diagrams, as in: (*) --> "Open the door"
const OLD_ACTIVITY = /^\(\*\)|(?:-|=)>\s*\(\*\)/;
const ADDRESS_WITH_WORDS = /\[\[[^\s\]{]+(?:\{[^}]*\})?\s+[^\]\s][^\]]*\]\]/;
const WORTH_IT = 0.5;

/**
 * @param readInclude reads the files that a diagram includes, as in includesOf(). Without it they are not read.
 * @returns {{ kind: string, mermaid?: string, losses?: object[], problem?: string }[]}
 */
export function convert(text, { readInclude } = {}) {
  return findDiagrams(text).map((diagram) => convertDiagram(diagram, readInclude));
}

function convertDiagram({ tag, lines: written }, readInclude) {
  if (tag !== 'uml') return { kind: tag, problem: `@start${tag} diagrams are not supported yet` };
  const { lines, losses, problem } = preprocess(written, readInclude);
  if (problem) return { kind: 'unknown', problem };
  if (lines.length === 0) return { kind: 'unknown', problem: 'there is nothing to draw' };
  if (lines.some((line) => OLD_ACTIVITY.test(line.text))) {
    return { kind: 'activity', problem: 'the old syntax of activity diagrams, with (*), is not supported yet' };
  }
  const possible = KINDS.filter(({ needs }) => !needs || lines.some((line) => needs.test(line.text)));
  const results = possible.map(({ kind, read }) => attempt(kind, read, lines));
  const best = results.reduce((chosen, result) => (result.unknown < chosen.unknown ? result : chosen));
  if (best.unknown > lines.length * WORTH_IT) {
    return { kind: 'unknown', problem: 'this kind of diagram is not supported yet' };
  }
  const all = [...losses, ...best.losses];
  return { kind: best.kind, mermaid: best.mermaid, losses: inOrder([...all, ...lostAddresses(lines, all)]) };
}

/** `[[https://example.com the shop]]` in a text: only its words are kept. */
function lostAddresses(lines, losses) {
  const reported = new Set(losses.map(({ line }) => line));
  return lines
    .filter(({ number, text }) => ADDRESS_WITH_WORDS.test(text) && !reported.has(number))
    .map(({ number, text }) => ({ line: number, text, reason: NO_ADDRESS }));
}

function inOrder(losses) {
  return losses.sort((one, other) => one.line - other.line);
}

function attempt(kind, read, lines) {
  const reader = new Reader(lines);
  const mermaid = read(reader);
  const unknown = reader.losses.filter((loss) => loss.reason === NOT_UNDERSTOOD).length;
  return { kind, mermaid, losses: reader.losses, unknown };
}
