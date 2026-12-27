// Activity diagrams, in the syntax that starts with `start` or `:Do this;`. They become flowcharts.
//
// PlantUML has no names for the steps: each one follows the one before it. So the diagram remembers the loose
// ends, which are the steps that still wait for the next one, and each new step is joined to all of them.

import { describeBody } from './arrow.js';
import { boxStyle, lineStyle } from './colours.js';
import { commonRules } from './common.js';
import { linkLine, writeActivity } from './flowchart.js';
import { Names } from './names.js';
import { noteRules } from './notes.js';
import { splitColours } from './patterns.js';
import { NOT_UNDERSTOOD, STYLING } from './reader.js';
import { asOneText, toMermaidText, unquote } from './text.js';

// What only this kind of diagram has. Without one of these lines the text is of another kind.
export const ACTIVITY_LINE = new RegExp([
  '^(?:start|stop|repeat|fork|split)$',
  String.raw`^(?:#[^:]*)?:.*[;|<>/\]}]$`,
  '^:[^:]*$',
  String.raw`^(?:if|while|switch)\s*\(`,
  String.raw`^\|[^|]+\|$`,
].join('|'), 'i');

const NO_NAME = '(?!)';
const COLOUR = String.raw`#[\w#\\/|-]+`;
// A step ends in a semicolon. A stereotype after it can say its shape or its colour: `:Save; <<procedure>>`
const STEREOTYPE_END = String.raw`\s*(?:<<\s*(?<stereotype>[^\s<>]+(?:\s+[^\s<>]+)*)\s*>>)?`;
const STEP = new RegExp(String.raw`^(?<colour>${COLOUR})?\s*:(?<text>.*?)(?<shape>;)${STEREOTYPE_END}$`, 'i');
const STEP_LAST_LINE = new RegExp(`;${STEREOTYPE_END}$`);
// In old versions of PlantUML other characters did it too, and said the shape: `:Save|`. They can also be part of
// a text that goes on in the next line, so they only count if another statement comes after them.
const OLD_STEP = new RegExp(String.raw`^(?<colour>${COLOUR})?\s*:(?<text>.*)(?<shape>[|<>/\]}])$`, 'i');
const STATEMENT = new RegExp([
  String.raw`^(?:${COLOUR})?\s*:`, String.raw`^[|}]`, '^-.*>',
  String.raw`^(?:start|stop|end|kill|detach|break|if|else|while|repeat|fork|split|switch|case)\b`,
  String.raw`^(?:note|floating|partition)\b`,
].join('|'), 'i');
const SHAPES = {
  '|': 'procedure', '<': 'signal', '>': 'signal', '/': 'signal',
  procedure: 'procedure', input: 'signal', output: 'signal',
};
const PLAIN_STEREOTYPES = ['task', 'continuous', 'load', 'save', 'object', 'objectsignal'];

// `-> then;`, `-[#blue,dashed]-> then;` or `-left-> then;`
const ARROW_BODY = String.raw`-(?:\[[^\]]*\]|left|right|up|down)*-?`;
const ARROW = new RegExp(String.raw`^(?<body>${ARROW_BODY})>\s*(?<text>.*?);?$`, 'i');
const LONG_ARROW = new RegExp(String.raw`^${ARROW_BODY}>\s*[^;\s][^;]*$`, 'i');

const LABEL = (name) => String.raw`\((?<${name}>.*)\)`;
// A text can have parentheses too. These two end in the first one after which the rest of the line fits, so the
// patterns that use them ask before if the line has the end that they need.
const QUESTION = String.raw`\((?<question>.*?)\)`;
const ANSWER = String.raw`(?:\s*(?:is|equals?)\s*\((?<answer>.*?)\))?`;
const LOOP_ARROW = String.raw`(?:\s*-\[[^\[\]]*\]->)?`;
// The last parenthesis of the line is not closed: `if (Is it` or `if (Is it open?) then (yes,`
const OPEN_QUESTION = /^(?:if|else|elseif|while|end ?while|repeat ?while|switch|case)\b.*\([^()]*$/i;

class ActivityDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.children = [];
    this.links = [];
    this.lanes = new Map();
    this.lane = null;
    this.groups = [];
    this.loose = [];
    this.blocks = [];
    this.last = null;
    this.counts = {};
  }

  create(kind, label) {
    this.counts[kind] = (this.counts[kind] ?? 0) + 1;
    const id = this.names.idFor(`${kind} ${this.counts[kind]}`);
    return { id, kind, label, children: [], isContainer: false };
  }

  /** The things of the lane or group where the next step goes. */
  get place() {
    return (this.groups.at(-1) ?? this.lane)?.children ?? this.children;
  }

  step(kind, label = '', style = '') {
    const step = { ...this.create(kind, label), style };
    this.place.push(step);
    this.connect(step);
    this.loose = [looseEnd(step)];
    this.last = step;
    return step;
  }

  connect(step) {
    for (const { step: from, label, isDotted, style } of this.loose) {
      this.links.push({ from, to: step, line: linkLine({ isDotted, hasEnd: true }), label, style });
    }
    for (const block of this.blocks) {
      if (block.type === 'repeat') block.first ??= step;
    }
  }

  /** Joins the loose ends in an empty diamond, as PlantUML does where several paths meet. */
  merge() {
    if (this.loose.length > 0) this.step('decision');
  }

  finish(kind) {
    this.step(kind);
    this.loose = [];
  }

  /** The path ends here without a symbol. The text of an arrow needs something to point to. */
  detach() {
    if (this.loose.some(({ label }) => label)) this.merge();
    this.loose = [];
  }

  arrow({ body, text }, style) {
    const { isDotted, isHidden } = describeBody(body);
    if (isHidden) {
      this.loose = [];
      return;
    }
    if (text && this.loose.length > 1) this.merge();
    const label = toMermaidText(text);
    this.loose = this.loose.map((end) => ({
      ...end,
      label: [end.label, label].filter(Boolean).join(' '),
      isDotted: end.isDotted || isDotted,
      style: style || end.style,
    }));
  }

  open(type, line, details = {}) {
    this.blocks.push({ type, line, ends: [], ...details });
  }

  /** The block that a line such as `else` belongs to. Without it, the line is reported. */
  current(type, line) {
    const block = this.blocks.at(-1);
    if (block?.type === type) return block;
    this.reader.lose(line, `there is no "${type}" open here`);
    return null;
  }

  close(type, line) {
    const block = this.current(type, line);
    if (block) this.blocks.pop();
    return block;
  }

  ask(question, answer) {
    const decision = this.step('decision', toMermaidText(question));
    this.loose = [looseEnd(decision, answer)];
    return decision;
  }

  openIf({ question, answer, then }, line) {
    this.open('if', line);
    this.blocks.at(-1).decision = this.ask(question, answer ?? then);
  }

  /** Leaves the path that was being written and starts another one. */
  startPath(block, ...loose) {
    block.ends.push(...this.loose);
    this.loose = loose;
  }

  elseIf({ before, question, answer, then }, line) {
    const block = this.current('if', line);
    if (!block) return;
    this.startPath(block, looseEnd(block.decision, before));
    block.decision = this.ask(question, answer ?? then);
  }

  otherwise({ label }, line) {
    const block = this.current('if', line);
    if (!block) return;
    this.startPath(block, looseEnd(block.decision, label));
    block.hasElse = true;
  }

  closeIf(line) {
    const block = this.close('if', line);
    if (!block) return;
    this.startPath(block);
    this.loose = block.hasElse ? block.ends : [...block.ends, looseEnd(block.decision)];
  }

  openSwitch({ question }, line) {
    this.open('switch', line);
    this.blocks.at(-1).decision = this.ask(question);
    this.loose = [];
  }

  openCase({ label }, line) {
    const block = this.current('switch', line);
    if (block) this.startPath(block, looseEnd(block.decision, label));
  }

  openWhile({ question, answer }, line) {
    const decision = this.ask(question, answer);
    this.open('while', line, { decision });
  }

  closeWhile({ label }, line) {
    const block = this.close('while', line);
    if (!block) return;
    this.goBack(block, block.decision);
    this.loose = [looseEnd(block.decision, label), ...block.ends];
  }

  closeRepeat({ question, answer, not }, line) {
    const block = this.close('repeat', line);
    if (!block) return;
    const decision = this.ask(question ?? '', answer);
    this.goBack(block, block.first ?? decision);
    this.loose = [looseEnd(decision, not), ...block.ends];
  }

  /** Joins the end of a loop to its start, through the step of `backward` if there is one. */
  goBack(block, start) {
    if (block.backward) {
      this.connect(block.backward);
      this.loose = [looseEnd(block.backward)];
    }
    this.connect(start);
  }

  backward(text, line) {
    const loop = this.blocks.at(-1);
    if (loop?.type !== 'while' && loop?.type !== 'repeat') {
      this.reader.lose(line, 'there is no loop open here');
      return;
    }
    loop.backward = this.create('action', text);
    this.place.push(loop.backward);
  }

  breakLoop(line) {
    const loop = this.blocks.findLast(({ type }) => type === 'while' || type === 'repeat');
    if (loop) this.startPath(loop);
    else this.reader.lose(line, 'there is no loop open here');
  }

  openFork(line) {
    this.open('fork', line, { before: [looseEnd(this.step('bar'))] });
  }

  openSplit(line) {
    // The start of a loop has to be one step, and here there would be several.
    if (this.blocks.some(({ type, first }) => type === 'repeat' && !first)) this.merge();
    this.open('split', line, { before: this.loose });
  }

  nextPath(type, line) {
    const block = this.current(type, line);
    if (block) this.startPath(block, ...block.before);
  }

  closePaths(type, symbol, line) {
    const block = this.close(type, line);
    if (!block) return;
    this.startPath(block);
    this.loose = block.ends;
    if (symbol && this.loose.length > 0) this.step(symbol);
  }

  enterLane({ id, title }, style, line) {
    const key = (id ?? title).trim();
    if (!this.lanes.has(key)) {
      const lane = { ...this.create('lane', toMermaidText(title)), isContainer: true, line };
      this.lanes.set(key, lane);
      this.children.push(lane);
    }
    this.lane = this.lanes.get(key);
    this.lane.style ||= style;
  }

  openGroup(title, line, style = '') {
    const group = { ...this.create('group', toMermaidText(title)), isContainer: true, line, style };
    this.place.push(group);
    this.groups.push(group);
  }

  closeGroup(line) {
    if (!this.groups.pop()) this.reader.lose(line, 'there is nothing to close');
  }

  addNote({ text, about }) {
    const note = this.create('note', text);
    this.place.push(note);
    // A note at the start of a lane or a group is not about the last step of the one before.
    const isAboutLast = about === null && this.place.includes(this.last);
    if (isAboutLast) this.links.push({ from: note, to: this.last, line: '-.-', label: '' });
  }

  toMermaid(settings) {
    this.detach();
    for (const { line } of this.blocks) this.reader.lose(line, 'this block has no end');
    return writeActivity(this.withoutEmpty(this.children), this.links, settings);
  }

  /** Mermaid would draw a group with nothing inside as one more step. */
  withoutEmpty(things) {
    const kept = [];
    for (const thing of things) {
      const children = this.withoutEmpty(thing.children);
      if (thing.isContainer && children.length === 0) this.reader.lose(thing.line, 'it is empty, so it is not drawn');
      else kept.push({ ...thing, children });
    }
    return kept;
  }
}

function looseEnd(step, label = '') {
  return { step, label: toMermaidText(label), isDotted: false, style: '' };
}

function stepRules(diagram) {
  const { reader } = diagram;
  const readArrow = (groups, line) => diagram.arrow(groups, lineStyle(groups.body, '', line, reader));
  const readStep = ({ colour, text, shape, stereotype }, line) => {
    const kind = stereotype?.toLowerCase();
    const isColour = kind?.startsWith('#');
    const style = boxStyle(colour ?? (isColour ? kind : ''), line, reader);
    const isKnown = !kind || isColour || SHAPES[kind] || PLAIN_STEREOTYPES.includes(kind);
    if (!isKnown) reader.lose(line, `<<${stereotype}>> is not drawn`);
    diagram.step(SHAPES[kind ?? shape] ?? 'action', toMermaidText(text), style);
  };
  return [
    { pattern: /^start$/i, read: () => diagram.step('start') },
    { pattern: /^stop$/i, read: () => diagram.finish('stop') },
    { pattern: /^end$/i, read: () => diagram.finish('end') },
    { pattern: /^(?:detach|kill)$/i, read: () => diagram.detach() },
    { pattern: /^break$/i, read: (_, line) => diagram.breakLoop(line) },
    { pattern: /^backward\s*:(?<text>.*);$/i,
      read: ({ text }, line) => diagram.backward(toMermaidText(text), line) },
    { pattern: STEP, read: readStep },
    {
      pattern: OLD_STEP,
      isFor: (_, next) => !next || STATEMENT.test(next.text),
      read: readStep,
    },
    { pattern: new RegExp(String.raw`^(?:${COLOUR})?\s*:`), read: joinThrough(STEP_LAST_LINE, STEP, readStep) },
    { pattern: LONG_ARROW, read: joinThrough(/;$/, ARROW, readArrow) },
    { pattern: ARROW, read: readArrow },
    // A list is a short way to write steps.
    { pattern: /^(?:\*+|-+)\s*(?<text>[^\s*-].*)$/, read: ({ text }) => diagram.step('action', toMermaidText(text)) },
    { pattern: /^\((?<name>[^()*]{1,3})\)$/, read: ({ name }) => diagram.step('connector', toMermaidText(name)) },
  ];
}

/** The two ways to end a question: with an answer, `if (Open?) then (yes)`, and without it, `if (Open?) then`. */
function questionRules(start, read) {
  const question = String.raw`${start}\s*${QUESTION}${ANSWER}`;
  const withAnswer = String.raw`^(?=.*\)$)${question}(?:\s*then)?(?:\s*${LABEL('then')})?$`;
  const withoutAnswer = String.raw`^(?=.*\)\s*then$)${question}\s*then$`;
  return [withAnswer, withoutAnswer].map((pattern) => ({ pattern: new RegExp(pattern, 'i'), read }));
}

/** Reads a statement of several lines: joins them up to the one that fits `end`. */
function joinThrough(end, pattern, read) {
  return (_, line, reader) => {
    const text = asOneText([line, ...reader.takeThrough(end)]);
    const match = text.match(pattern);
    if (match) read(match.groups, { ...line, text }, reader);
    else reader.lose(line, NOT_UNDERSTOOD);
  };
}

function choiceRules(diagram) {
  return [
    ...questionRules('if', (groups, line) => diagram.openIf(groups, line)),
    ...questionRules(String.raw`(?:\((?<before>.*?)\)\s*)?else ?if`, (groups, line) => diagram.elseIf(groups, line)),
    { pattern: new RegExp(String.raw`^else(?:\s*${LABEL('label')})?$`, 'i'),
      read: (groups, line) => diagram.otherwise(groups, line) },
    { pattern: /^end ?if$/i, read: (_, line) => diagram.closeIf(line) },
    { pattern: new RegExp(String.raw`^switch\s*${QUESTION}$`, 'i'),
      read: (groups, line) => diagram.openSwitch(groups, line) },
    { pattern: new RegExp(String.raw`^case\s*${LABEL('label')}$`, 'i'),
      read: (groups, line) => diagram.openCase(groups, line) },
    { pattern: /^end ?switch$/i, read: (_, line) => diagram.closePaths('switch', null, line) },
  ];
}

function loopRules(diagram) {
  return [
    { pattern: new RegExp(String.raw`^(?=.*\)$)while\s*${QUESTION}${ANSWER}$`, 'i'),
      read: (groups, line) => diagram.openWhile(groups, line) },
    { pattern: new RegExp(String.raw`^end ?while(?:\s*${LABEL('label')})?$`, 'i'),
      read: (groups, line) => diagram.closeWhile(groups, line) },
    {
      pattern: new RegExp(
        String.raw`^repeat ?while(?:(?=.*\)${LOOP_ARROW}$)\s*${QUESTION}${ANSWER}(?:\s*not\s*\((?<not>.*?)\))?)?`
        + String.raw`${LOOP_ARROW}$`, 'i'),
      read: (groups, line) => diagram.closeRepeat(groups, line),
    },
    { pattern: /^repeat$/i, read: (_, line) => diagram.open('repeat', line) },
    {
      pattern: /^repeat\s*(?<text>:.*;)$/i,
      read: ({ text }, line, reader) => {
        diagram.open('repeat', line);
        reader.applyOne(stepRules(diagram), { ...line, text });
      },
    },
  ];
}

function pathRules(diagram) {
  return [
    { pattern: /^fork$/i, read: (_, line) => diagram.openFork(line) },
    { pattern: /^fork ?again$/i, read: (_, line) => diagram.nextPath('fork', line) },
    {
      pattern: /^(?:end ?fork|fork ?end)(?:\s*\{(?<condition>.*)\})?$/i,
      read: ({ condition }, line, reader) => {
        diagram.closePaths('fork', 'bar', line);
        if (condition) reader.lose(line, 'Mermaid has no text next to the end of a fork');
      },
    },
    { pattern: /^end ?merge$/i, read: (_, line) => diagram.closePaths('fork', 'decision', line) },
    { pattern: /^split$/i, read: (_, line) => diagram.openSplit(line) },
    { pattern: /^split ?again$/i, read: (_, line) => diagram.nextPath('split', line) },
    { pattern: /^(?:end ?split|split ?end)$/i, read: (_, line) => diagram.closePaths('split', null, line) },
  ];
}

// Its colour is before the title or after it: `partition #LightBlue Shop {`
const CONTAINER = new RegExp(
  String.raw`^(?:partition|package|rectangle|card)\s+(?<colour>${COLOUR}\s+)?(?<rest>.*)$`, 'i');
// `|Shop|`, `|#LightBlue|Shop|`, `|s|Shop|` or all of it: `|#LightBlue|s|Shop|`
const LANE = /^\|(?:(?<colour>#\w+)\|)?(?:(?<id>[^|]+)\|)?(?<title>[^|]+)\|$/;
const LANE_WITH_ALIAS = /^\|(?:(?<colour>#\w+)\|)?(?<id>[^|]+)\|\s*(?<title>[^|\s][^|]*)$/;

function placeRules(diagram) {
  const { reader } = diagram;
  const enterLane = (groups, line) => {
    diagram.enterLane(groups, boxStyle(groups.colour, line, reader), line);
  };
  return [
    { pattern: LANE, read: enterLane },
    { pattern: LANE_WITH_ALIAS, read: enterLane },
    {
      pattern: CONTAINER,
      read: ({ colour, rest }, line) => {
        const { name, colours } = splitColours(withoutBrace(rest));
        diagram.openGroup(unquote(name), line, boxStyle(colour ?? colours, line, reader));
      },
    },
    { pattern: /^group(?:\s+(?<title>.*)|\{)?$/i,
      read: ({ title = '' }, line) => diagram.openGroup(withoutBrace(title), line) },
    { pattern: /^(?:\}|end ?group)$/i, read: (_, line) => diagram.closeGroup(line) },
  ];
}

/** The title of a group, without the brace that opens it. */
function withoutBrace(title) {
  return title.replace(/\{$/, '').trimEnd();
}

/** `if (Is it open` goes on in the next lines. */
function joinQuestion(rules) {
  return {
    pattern: OPEN_QUESTION,
    read: (_, line, reader) => {
      const text = asOneText([line, ...reader.takeThrough(/\)/)]);
      if (!text.includes(')') || !reader.applyOne(rules, { ...line, text })) reader.lose(line, NOT_UNDERSTOOD);
    },
  };
}

/** `#pink:if (Open?) then (yes)`: the colour is the one of the question, and the rest is read as usual. */
function withColour(diagram, rules) {
  return {
    pattern: new RegExp(String.raw`^(?<colour>${COLOUR}):(?<statement>(?:if|while|repeat|switch)\b[^;]*)$`, 'i'),
    read: ({ colour, statement }, line, reader) => {
      const { last } = diagram;
      if (!reader.applyOne(rules, { ...line, text: statement })) reader.lose(line, NOT_UNDERSTOOD);
      if (diagram.last === last) reader.lose(line, STYLING);
      else diagram.last.style = boxStyle(colour, line, reader);
    },
  };
}

/** PlantUML accepts `endif;` and `stop;` too. */
function withoutSemicolon(rules) {
  return {
    pattern: /^(?<statement>[^:]*[^:\s])\s*;$/,
    read: ({ statement }, line, reader) => {
      if (!reader.applyOne(rules, { ...line, text: statement })) reader.lose(line, NOT_UNDERSTOOD);
    },
  };
}

export function readActivity(reader) {
  const settings = {};
  const diagram = new ActivityDiagram(reader);
  const questions = [...choiceRules(diagram), ...loopRules(diagram)];
  const rules = [
    ...commonRules(settings),
    ...noteRules({ name: NO_NAME, addNote: (note) => diagram.addNote(note) }),
    ...questions,
    withColour(diagram, questions),
    joinQuestion(questions),
    ...pathRules(diagram),
    ...stepRules(diagram),
    ...placeRules(diagram),
  ];
  reader.apply([...rules, withoutSemicolon(rules)]);
  return diagram.toMermaid(settings);
}
