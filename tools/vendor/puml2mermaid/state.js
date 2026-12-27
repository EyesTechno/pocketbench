// State diagrams.

import { describeBody, hasColour, relationPattern } from './arrow.js';
import { boxStyle } from './colours.js';
import { commonRules, heading } from './common.js';
import { Names } from './names.js';
import { lineNoteRule } from './notes.js';
import { ADDRESS, COLOURS, NO_ADDRESS, NO_MORE_DOTS, STEREOTYPE_TEXT } from './patterns.js';
import { STYLING } from './reader.js';
import { joinLines, NO_TEXT, stackTexts, toMermaidText, unquote } from './text.js';

const PLAIN_NAME = String.raw`[\p{L}\p{N}_.]+${NO_MORE_DOTS}`;
const HISTORY = String.raw`(?:${PLAIN_NAME})?\[H\*?\]`;
const NAME = String.raw`\[\*\]|${HISTORY}|"[^"]+"|${PLAIN_NAME}`;
const DECLARATION = new RegExp(
  String.raw`^state\s+(?<first>"[^"]*"|${PLAIN_NAME})(?:\s+as\s+(?<second>"[^"]*"|${PLAIN_NAME}))?`
  + String.raw`(?:\s*<<(?<stereotype>${STEREOTYPE_TEXT})>>)?${ADDRESS}(?<colours>${COLOURS})`
  + String.raw`\s*(?:(?<open>\{)|:\s*(?<description>.*))?$`,
  'iu',
);
const START_OR_END = '[*]';
const MERMAID_STEREOTYPES = ['choice', 'fork', 'join'];

class StateDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.states = new Map();
    this.open = [];
    this.lines = [];
    this.lastState = null;
    this.lastArrow = null;
  }

  write(text) {
    this.lines.push(`${'  '.repeat(this.open.length + 1)}${text}`);
  }

  create(name) {
    return { id: this.names.idFor(name), hasContent: false, hasLabel: false, arrows: [] };
  }

  /** The state with this name, which is declared on its first use. */
  find(name) {
    const known = this.states.get(name);
    if (known) return known;
    const state = this.create(name);
    this.states.set(name, state);
    if (state.id !== name) {
      state.hasLabel = true;
      this.write(declaration(name, state));
    }
    return state;
  }

  declare(groups, line) {
    const { first, second, stereotype, open, description } = groups;
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const name = unquote(isLabelFirst ? second : first);
    const label = second === undefined ? name : unquote(isLabelFirst ? first : second);
    const isNew = !this.states.has(name);
    const state = this.states.get(name) ?? this.create(name);
    this.states.set(name, state);
    this.lastState = state;

    const start = declaration(label, state);
    if (open) this.openState(state, start);
    else if (stereotype) this.writeSpecial(state, stereotype.trim().toLowerCase(), line);
    else if (isNew || second !== undefined) this.write(start);
    state.hasLabel ||= !stereotype;
    this.decorate(state, groups, line);
    if (description) this.describe(name, state, description, line);
  }

  // Mermaid 11 would paint only the inside of a state with others, and not what is behind its name.
  decorate(state, { colours, address, open }, line) {
    if (address) this.reader.lose(line, NO_ADDRESS);
    if (open && colours) this.reader.lose(line, STYLING);
    else state.style = boxStyle(colours, line, this.reader) || state.style;
  }

  openState(state, start) {
    state.hasContent = true;
    this.write(`${start} {`);
    this.open.push(state);
    this.reader.checkDepth(this.open);
  }

  writeSpecial(state, stereotype, line) {
    if (MERMAID_STEREOTYPES.includes(stereotype)) {
      this.write(`state ${state.id} <<${stereotype}>>`);
      return;
    }
    this.write(declaration(state.id, state));
    this.reader.lose(line, `Mermaid has no <<${stereotype}>>, so it is a normal state`);
  }

  describe(name, state, description, line) {
    if (state.hasContent) this.reader.lose(line, 'Mermaid has no description for a state with others inside');
    else this.writeDescription(name, state, description);
  }

  // Without a label of its own, Mermaid would draw the description in the place of the name.
  writeDescription(name, state, description) {
    if (!state.hasLabel) this.write(declaration(name, state));
    state.hasLabel = true;
    this.write(`${state.id} : ${toMermaidText(description)}`);
  }

  end(name, line) {
    if (name === START_OR_END) return START_OR_END;
    if (/\[H\*?\]$/.test(name)) this.reader.lose(line, 'Mermaid has no history, so it is a normal state');
    this.lastState = this.find(unquote(name));
    return this.lastState.id;
  }

  relate(groups, line) {
    const { from, left, body, right, to, label } = groups;
    const isReversed = Boolean(left) && !right;
    const start = this.end(isReversed ? to : from, line);
    const end = this.end(isReversed ? from : to, line);
    this.lastArrow = null;
    if (describeBody(body).isHidden) return;
    if (hasColour(groups)) this.reader.lose(line, STYLING);
    const text = label ? toMermaidText(label) : '';
    const arrow = text ? `${start} --> ${end} : ${text}` : `${start} --> ${end}`;
    // Mermaid 11 fails if a state has an arrow of its own inside, so it waits until the state is closed.
    const around = this.open.find((state) => state.id === start || state.id === end);
    if (around) around.arrows.push(arrow);
    else this.write(arrow);
    const place = around?.arrows ?? this.lines;
    this.lastArrow = { place, index: place.length - 1, text };
  }

  /** The note goes in the text of the last arrow. */
  addToLine(note) {
    if (!this.lastArrow) return false;
    const { place, index, text } = this.lastArrow;
    const arrow = place[index];
    const start = text ? arrow.slice(0, -text.length) : `${arrow} : `;
    this.lastArrow.text = stackTexts(text, note);
    place[index] = start + this.lastArrow.text;
    return true;
  }

  note(side, name, text) {
    const state = name ? this.find(unquote(name)) : this.lastState;
    // Mermaid only places notes at the sides.
    const place = side.toLowerCase() === 'left' ? 'left' : 'right';
    if (state) this.write(`note ${place} of ${state.id} : ${text}`);
  }

  close(line) {
    const closed = this.open.pop();
    if (!closed) {
      this.reader.lose(line, 'there is nothing to close');
      return;
    }
    if (this.lines.at(-1).endsWith('{')) {
      // Mermaid 11 cannot draw a state that says it has others inside and has none.
      this.lines.push(this.lines.pop().replace(/ \{$/, ''));
    } else {
      this.write('}');
    }
    if (this.lastArrow?.place === closed.arrows) {
      this.lastArrow = { ...this.lastArrow, place: this.lines, index: this.lines.length + this.lastArrow.index };
    }
    for (const arrow of closed.arrows) this.write(arrow);
    closed.arrows = [];
  }

  separateRegions(line) {
    if (this.open.length > 0) this.write('--');
    else this.reader.lose(line, 'Mermaid only separates regions inside a state');
  }

  toMermaid(settings) {
    while (this.open.length > 0) this.close();
    const direction = settings.direction ? [`  direction ${settings.direction}`] : [];
    return [...heading('stateDiagram-v2', settings.title), ...direction, ...this.lines, ...this.styles()].join('\n');
  }

  styles() {
    const painted = [...this.states.values()].filter(({ style, hasContent }) => style && !hasContent);
    return painted.flatMap(({ id, style }, index) => [
      `  classDef colour${index + 1} ${style}`, `  class ${id} colour${index + 1}`,
    ]);
  }
}

// The label is always there, because Mermaid 13 reads `state A` and the next line as one long name.
function declaration(label, { id }) {
  return `state "${toMermaidText(label) || NO_TEXT}" as ${id}`;
}

const NOTE_PLACE = String.raw`^note\s+(?<side>left|right|top|bottom)(?:\s+of\s+(?<who>${NAME}))?(?<colours>${COLOURS})`;

function noteRules(diagram) {
  const skipNote = (_, line, reader) => {
    reader.lose(line, 'Mermaid needs a state for each note');
    if (!/[:"]/.test(line.text)) reader.takeUntil(/^end ?note$/i);
  };
  return [
    lineNoteRule((text) => diagram.addToLine(text)),
    {
      pattern: new RegExp(String.raw`${NOTE_PLACE}(?:\s*:\s*(?<text>.*))?$`, 'iu'),
      read: ({ side, who, colours, text }, line, reader) => {
        if (colours) reader.lose(line, STYLING);
        const note = text === undefined ? joinLines(reader.takeUntil(/^end ?note$/i)) : toMermaidText(text);
        diagram.note(side, who, note);
      },
    },
    { pattern: /^note\b/i, read: skipNote },
  ];
}

export function readState(reader) {
  const settings = {};
  const diagram = new StateDiagram(reader);
  reader.apply([
    ...commonRules(settings),
    ...noteRules(diagram),
    { pattern: /^hide\b/i, read: (_, line) => reader.lose(line, STYLING) },
    { pattern: DECLARATION, read: (groups, line) => diagram.declare(groups, line) },
    { pattern: /^\}$/, read: (_, line) => diagram.close(line) },
    { pattern: /^(?:--+|\|\|+)$/, read: (_, line) => diagram.separateRegions(line) },
    { pattern: relationPattern(NAME), read: (groups, line) => diagram.relate(groups, line) },
    {
      pattern: new RegExp(String.raw`^(?<name>"[^"]+"|${PLAIN_NAME})\s*:\s*(?<text>.+)$`, 'u'),
      read: ({ name, text }, line) => diagram.describe(unquote(name), diagram.find(unquote(name)), text, line),
    },
  ]);
  return diagram.toMermaid(settings);
}
