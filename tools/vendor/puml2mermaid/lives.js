// Where participants begin and end in a sequence diagram. In Mermaid both are part of a message: the one that
// creates the participant has to go to it, and nothing can use it before the first or after the last one.

import { NO_TEXT } from './text.js';

const NOT_CREATED = 'it is drawn at the top, not where it is created';
const NOT_ENDED = 'the end of a participant is not drawn';

export class Lives {
  constructor(reader) {
    this.reader = reader;
    this.used = new Set();
    this.waiting = new Map();
    this.created = [];
    this.ended = new Map();
    this.last = null;
  }

  /** The next message to this participant creates it. */
  create(participant, line) {
    if (this.used.has(participant) || participant.isInBox) this.reader.lose(line, NOT_CREATED);
    else this.waiting.set(participant, line);
  }

  /** @param entry what the diagram writes for the message */
  message(entry, from, to) {
    if (this.waiting.has(to) && from !== to) {
      entry.creates = to;
      this.created.push(to);
      this.waiting.delete(to);
    }
    this.use(from);
    this.use(to);
    this.last = { entry, from, to };
  }

  use(participant) {
    if (this.waiting.has(participant)) this.reader.lose(this.waiting.get(participant), NOT_CREATED);
    this.waiting.delete(participant);
    this.used.add(participant);
    const end = this.ended.get(participant);
    if (!end) return;
    delete end.entry.ends;
    this.ended.delete(participant);
    this.reader.lose(end.line, 'it is used again after its end, so the end is not drawn');
  }

  end(participant, line) {
    const { entry, from, to } = this.last ?? {};
    const isPossible = from !== to && [from, to].includes(participant) && !entry.ends && entry.creates !== participant;
    if (!isPossible) {
      this.reader.lose(line, NOT_ENDED);
      return;
    }
    entry.ends = participant;
    this.ended.set(participant, { entry, line });
  }

  /** A message in one part of a block says nothing about what comes after that part. */
  leavePart() {
    this.last = null;
  }

  finish() {
    for (const line of this.waiting.values()) this.reader.lose(line, NOT_CREATED);
  }

  /** What is written before a message. The end of a participant that is still active would hide its name. */
  before(entry, body) {
    const { creates, ends } = entry;
    const lines = creates ? [`create ${declaration(creates)}`] : [];
    if (!ends) return lines;
    const earlier = body.slice(0, body.indexOf(entry));
    const count = (kind) => earlier.filter((one) => one[kind] === ends).length;
    const active = count('activates') - count('deactivates');
    return [...lines, ...Array(active).fill(`deactivate ${ends.id}`), `destroy ${ends.id}`];
  }

  /** `deactivate B` between the last message of B and its end: it was already written before that message. */
  isRepeated(entry, body) {
    const end = this.ended.get(entry.deactivates);
    return end !== undefined && body.indexOf(entry) > body.indexOf(end.entry);
  }
}

export function declaration({ id, label, kind }) {
  return label === id ? `${kind} ${id}` : `${kind} ${id} as ${label || NO_TEXT}`;
}
