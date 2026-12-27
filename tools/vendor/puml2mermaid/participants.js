// The participants of a sequence diagram, their order from left to right and the boxes around them.

import { declaration } from './lives.js';
import { Names } from './names.js';
import { toMermaidText, unquote } from './text.js';

// The name of the participant for arrows such as `[-> A`. No real name can have a line break.
const OUTSIDE = 'outside\n';

export class Participants {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.known = new Map();
    this.boxes = [];
    this.openBoxes = [];
  }

  /** The participant with this name, which is created on its first use. */
  find(name) {
    const key = unquote(name);
    if (!this.known.has(key)) {
      this.known.set(key, { id: this.names.idFor(key), label: toMermaidText(key), kind: 'participant', order: 0 });
    }
    return this.known.get(key);
  }

  /** What is out of the diagram. It goes at the side where it was first used. */
  findOutside(side) {
    if (!this.known.has(OUTSIDE)) {
      const order = side === 'left' ? -Infinity : Infinity;
      Object.assign(this.find(OUTSIDE), { label: 'outside', order });
    }
    return this.known.get(OUTSIDE);
  }

  openBox(title, colour, line) {
    const around = this.openBoxes.at(-1);
    if (around && !around.hasOthers) {
      this.reader.lose(around.line, 'Mermaid has no boxes inside others, so only the inner ones are drawn');
      for (const participant of around.members) participant.isInBox = false;
      Object.assign(around, { hasOthers: true, members: [] });
    }
    const box = { title, colour, line, members: [] };
    this.boxes.push(box);
    this.openBoxes.push(box);
  }

  closeBox() {
    this.openBoxes.pop();
  }

  /** Also one that was used before the box. */
  putInBox(participant) {
    const box = this.openBoxes.at(-1);
    if (!box || box.hasOthers || participant.isInBox) return;
    box.members.push(participant);
    participant.isInBox = true;
  }

  /** From left to right, without these ones. */
  sortedWithout(others) {
    return [...this.known.values()]
      .filter((participant) => !others.includes(participant))
      .sort((one, other) => compareOrder(one.order, other.order));
  }

  /** The lines that declare them. The members of a box go together, in the place of the first one. */
  declarations(participants) {
    const written = new Set();
    return participants.flatMap((participant) => {
      const box = this.boxes.find(({ members }) => members.includes(participant));
      if (!box) return [`  ${declaration(participant)}`];
      if (written.has(box)) return [];
      written.add(box);
      const members = participants.filter((candidate) => box.members.includes(candidate));
      const start = `  box ${box.colour} ${box.title}`.trimEnd();
      return [start, ...members.map((member) => `    ${declaration(member)}`), '  end'];
    });
  }
}

// Subtracting would give NaN for two equal infinities.
function compareOrder(one, other) {
  if (one === other) return 0;
  return one < other ? -1 : 1;
}
