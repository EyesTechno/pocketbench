// The old syntax of activity diagrams, with `(*)`, as in: (*) --> "Open the door". They become flowcharts too.
//
// Here the steps have names: a text between quotes is one, and the same text again is the same step. A line that
// starts with an arrow goes on from the last step, and after `if` or `else` it goes on from the question.

import { describeBody } from './arrow.js';
import { boxStyle, lineStyle } from './colours.js';
import { commonRules, HIDE } from './common.js';
import { linkLine, withoutEmpty, writeActivity } from './flowchart.js';
import { Names } from './names.js';
import { noteRules } from './notes.js';
import { splitColours } from './patterns.js';
import { NOT_UNDERSTOOD } from './reader.js';
import { asOneText, stackTexts, toMermaidText, toUnderscoredText, unquote } from './text.js';

// What only this syntax has: the circle where the diagram starts or ends.
export const OLD_ACTIVITY_LINE = /^\(\*(?:top)?\)|>\s*(?:\[[^\]>]*\]\s*)?\(\*(?:top)?\)/;

const NO_NAME = '(?!)';
const LETTER = String.raw`[\p{L}\p{N}_]`;
const CODE = String.raw`${LETTER}+(?:[.-]${LETTER}+)*(?!${LETTER}|[.-]${LETTER})`;
const CIRCLE = String.raw`\(\*(?:top|\d+)?\)`;
const BAR = String.raw`==+\s*${CODE}\s*==+`;
const QUOTED_STEP = String.raw`"[^"]+"(?:\s+as\s+${CODE})?`;
const STEP = `${CIRCLE}|${BAR}|${QUOTED_STEP}|${CODE}`;
const stepDetails = (end) => String.raw`(?:\s*<<(?<${end}Stereotype>[^<>]*)>>)?(?:\s*(?<${end}Colour>#\w+))?`;

// `-->`, `-left->`, `-[#red,dashed]->` or `..>`, and then its text: `-->[yes]`
const DIRECTION = '(?:left|right|up|down|le|ri|do|[lrud])';
const STYLE = String.raw`\[[^\]]*\]`;
const BODY = String.raw`[-.]+(?![-.])(?:${STYLE})?${DIRECTION}?(?:${STYLE})?[-.]*`;
const ARROW = String.raw`(?<body>${BODY})>\s*(?:\[(?<label>[^\]]+)\]\s*)?`;
const linkTo = (step) => new RegExp(
  String.raw`^(?:(?<from>${STEP})${stepDetails('from')}\s*)?${ARROW}(?<to>${step})${stepDetails('to')}`
  + String.raw`(?:\s+in\s+(?<lane>"[^"]+"|${CODE}))?$`, 'iu');
const LINK = linkTo(STEP);
// After an arrow, `Open the door` can be without quotes. Everything is its text, also `Open the door as open`.
const LINK_TO_WORDS = linkTo(String.raw`(?!["(=\[\s]).+?(?<!\s)`);

const WORD = String.raw`(?!then\b)\S+`;
const QUESTION = new RegExp(
  String.raw`^(?:(?<from>${STEP})\s*)?(?:${ARROW})?if\b\s*(?<question>"[^"]*"|${WORD}(?:\s+${WORD})*)?`
  + String.raw`(?:\s+as\s+(?<name>${CODE}))?(?:\s*then)?$`, 'iu');
// The text of a step goes on in the next lines while its quote is open.
const OPEN_STEP = /^[^"]*"(?:[^"]*"[^"]*")*[^"]*$/;

const NO_STEP_BEFORE = 'there is no step before it';
const NO_QUESTION = 'there is no "if" open here';

class OldActivityDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.root = { children: [], lanes: new Map() };
    this.lanes = [this.root];
    this.steps = new Map();
    this.circles = new Map();
    this.links = [];
    this.questions = [];
    this.noteCount = 0;
    this.last = null;
    this.lastLink = null;
  }

  create(kind, name, label, lane = this.lanes.at(-1)) {
    const step = { id: this.names.idFor(`${kind} ${name}`), kind, label, children: [], isContainer: false };
    lane.children.push(step);
    return step;
  }

  /** The step with this name, which is created on its first use. */
  find(written, lane) {
    const { bar, text, code } = readStep(written);
    const name = bar ?? code ?? text;
    if (!this.steps.has(name)) {
      const step = this.create(bar ? 'bar' : 'action', name, bar ? '' : toMermaidText(text), lane);
      this.steps.set(name, step);
    }
    return this.steps.get(name);
  }

  /** There is only one start and one end, wherever they are written, and one more for each number, as in `(*2)`. */
  findCircle(kind, written, lane) {
    const name = `${kind} ${written.match(/\d+/)?.[0] ?? ''}`;
    const count = [...this.circles.keys()].filter((known) => known.startsWith(kind)).length + 1;
    if (!this.circles.has(name)) this.circles.set(name, this.create(kind, count, '', lane));
    return this.circles.get(name);
  }

  decorate(step, stereotype, colour, line) {
    if (stereotype) this.reader.lose(line, `<<${stereotype}>> is not drawn`);
    if (colour) step.style = boxStyle(colour, line, this.reader);
  }

  /** The step where a line starts: the last one, if the line does not say it. */
  startOf({ from, fromStereotype, fromColour }, line) {
    if (from === undefined) {
      if (!this.last) this.reader.lose(line, NO_STEP_BEFORE);
      return this.last;
    }
    const step = isCircle(from) ? this.findCircle('start', from) : this.find(from);
    this.decorate(step, fromStereotype, fromColour, line);
    return step;
  }

  link(groups, line) {
    const from = this.startOf(groups, line);
    if (!from) return;
    const lane = groups.lane && this.findLane(unquote(groups.lane), line);
    const to = isCircle(groups.to) ? this.findCircle('stop', groups.to, lane) : this.find(groups.to, lane);
    this.decorate(to, groups.toStereotype, groups.toColour, line);
    this.join(from, to, groups, line);
    this.last = to;
  }

  join(from, to, { body, label = '' }, line) {
    const { isDotted, isHidden } = describeBody(body);
    this.lastLink = null;
    if (isHidden) return;
    const style = lineStyle(body, '', line, this.reader);
    this.lastLink = { from, to, line: linkLine({ isDotted, hasEnd: true }), label: toUnderscoredText(label), style };
    this.links.push(this.lastLink);
  }

  ask(groups, line) {
    const from = this.startOf(groups, line);
    if (!from) {
      this.questions.push(null);
      return;
    }
    const { question = '', name, body = '--', label } = groups;
    const decision = this.create('decision', name ?? line.number, toMermaidText(unquote(question)));
    if (name) this.steps.set(name, decision);
    this.join(from, decision, { body, label }, line);
    this.questions.push(decision);
    this.last = decision;
  }

  /** After a line that is not understood there is no last step, because the next one would be joined to a wrong one. */
  skipStep(line) {
    this.reader.lose(line, NOT_UNDERSTOOD);
    this.last = null;
  }

  skipQuestion(line) {
    this.skipStep(line);
    this.questions.push(null);
  }

  otherwise(line) {
    if (this.questions.length > 0) this.last = this.questions.at(-1);
    else this.reader.lose(line, NO_QUESTION);
  }

  /** The paths do not meet here: as in PlantUML, what comes next goes on only from the last step. */
  closeQuestion(line) {
    if (this.questions.length > 0) this.questions.pop();
    else this.reader.lose(line, NO_QUESTION);
  }

  /** A partition with the same title in the same place is the same one. */
  findLane(title, line) {
    const { children, lanes } = this.lanes.at(-1);
    if (!lanes.has(title)) {
      const id = this.names.idFor(`lane ${this.lanes.length} ${title}`);
      const label = toMermaidText(title);
      const lane = { id, kind: 'lane', label, children: [], isContainer: true, lanes: new Map(), line };
      lanes.set(title, lane);
      children.push(lane);
    }
    return lanes.get(title);
  }

  openLane(written, line) {
    const { name, colours } = splitColours(written.replace(/\{$/, '').trimEnd());
    const lane = this.findLane(unquote(name.trimEnd()), line);
    lane.style ||= boxStyle(colours, line, this.reader);
    this.lanes.push(lane);
    this.reader.checkDepth(this.lanes);
  }

  closeLane(line) {
    if (this.lanes.length > 1) this.lanes.pop();
    else this.reader.lose(line, 'there is nothing to close');
  }

  addNote({ text, about }) {
    this.noteCount += 1;
    const note = this.create('note', this.noteCount, text);
    if (about === null && this.last) this.links.push({ from: note, to: this.last, line: '-.-', label: '' });
  }

  addToLine(text) {
    if (!this.lastLink) return false;
    this.lastLink.label = stackTexts(this.lastLink.label, text);
    return true;
  }
}

const isCircle = (written) => written.startsWith('(*');

/** `===ready===`, `"Open the door"`, `"Open the door" as open` or only `open`. */
function readStep(written) {
  if (written.startsWith('=')) return { bar: written.replace(/^=+\s*|\s*=+$/g, '') };
  return written.match(/^"(?<text>[^"]+)"(?:\s+as\s+(?<code>.+))?$/i)?.groups ?? { text: written };
}

/** `--> "Open the` goes on in the next lines, up to the one with the other quote. */
function joinStep(rules) {
  return {
    pattern: OPEN_STEP,
    read: (_, line, reader) => {
      const text = asOneText([line, ...reader.takeThrough(/"/)]);
      reader.applyOne(rules, { ...line, text });
    },
  };
}

export function readOldActivity(reader) {
  const settings = {};
  const diagram = new OldActivityDiagram(reader);
  const stepRules = [
    { pattern: QUESTION, read: (groups, line) => diagram.ask(groups, line) },
    { pattern: LINK, read: (groups, line) => diagram.link(groups, line) },
    { pattern: /(?:^|[>\]]\s*)if\b/i, read: (_, line) => diagram.skipQuestion(line) },
    { pattern: LINK_TO_WORDS, read: (groups, line) => diagram.link(groups, line) },
    { pattern: /[-.=]>/, read: (_, line) => diagram.skipStep(line) },
  ];
  reader.apply([
    ...commonRules(settings),
    ...noteRules({
      name: NO_NAME, addNote: (note) => diagram.addNote(note), addToLine: (text) => diagram.addToLine(text),
    }),
    { pattern: HIDE, read: (_, line) => reader.lose(line, 'nothing is hidden') },
    { pattern: /^else$/i, read: (_, line) => diagram.otherwise(line) },
    { pattern: /^end ?if$/i, read: (_, line) => diagram.closeQuestion(line) },
    { pattern: /^partition\s+(?<written>.*)$/i, read: ({ written }, line) => diagram.openLane(written, line) },
    { pattern: /^(?:\}|end ?partition)$/i, read: (_, line) => diagram.closeLane(line) },
    joinStep(stepRules),
    ...stepRules,
  ]);
  return writeActivity(withoutEmpty(diagram.root.children, reader), diagram.links, settings);
}
