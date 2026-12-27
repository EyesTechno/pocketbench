// Sequence diagrams.

import { backgroundOf } from './colours.js';
import { commonRules, heading } from './common.js';
import { declaration, Lives } from './lives.js';
import { Names } from './names.js';
import { HYPHENS, STEREOTYPE, STEREOTYPE_TEXT } from './patterns.js';
import { NOT_UNDERSTOOD, STYLING } from './reader.js';
import { joinLines, NO_TEXT, stackTexts, toBlockText, toMermaidText, unquote, withoutSpot } from './text.js';

const NAME = String.raw`"[^"]+"|[\p{L}\p{N}_.@$/]+${HYPHENS}`;
const LEFT_HEAD = String.raw`(?:[ox](?=[-<\\/]))?(?:<<|<|\\\\|\\|//|/)?`;
const RIGHT_HEAD = String.raw`(?:>>|>|\\\\|\\|//|/)?(?:[ox](?=[\s"\]]))?`;
const LINE = String.raw`(?:\[#[^\]]*\])?-+(?:\[[^\]]*\]-*)?(?!-)`;
const MARK = String.raw`\+\+|--|\*\*|!!`;
const COLOUR = String.raw`#[\w#\\/|-]+`;

const MESSAGE = new RegExp(
  String.raw`^(?:&\s*)?(?:\{\w+\}\s*)?(?:(?<from>${NAME}|\[|\?)\s*)?`
  + String.raw`(?<left>${LEFT_HEAD})(?<line>${LINE})(?<right>${RIGHT_HEAD})`
  + String.raw`(?:\s*(?<to>${NAME}|\]|\?)(?:(?<![\]?])\s+as\s+(?<alias>${NAME}))?)?`
  + String.raw`(?<marks>(?:\s*(?:${MARK})){0,2})(?:\s*(?<colour>${COLOUR}))?\s*(?::\s*(?<text>.*))?$`,
  'u',
);

const KINDS = 'participant|actor|boundary|control|entity|database|collections|queue';
const PARTICIPANT = new RegExp(
  String.raw`^(?<create>create\s+)?(?:(?<kind>${KINDS})\s+)?(?<first>${NAME})(?:\s+as\s+(?<second>${NAME}))?`
  + String.raw`(?:\s*<<(?<stereotype>${STEREOTYPE_TEXT})>>)?(?:\s+order\s+(?<order>-?\d+))?`
  + String.raw`(?:\s*(?<colour>${COLOUR}))?$`,
  'iu',
);

// The name of the participant for arrows such as `[-> A`. No real name can have a line break.
const OUTSIDE = 'outside\n';
const isParticipant = (end) => end !== undefined && !/^[[\]?]$/.test(end);
const SEPARATOR_LINE = /^(?:--+|==+|\.\.+|__+)$/;
const GREY = 'rgba(128, 128, 128, 0.1)';

// How the parts of a block are separated. The other blocks have only one part.
const SEPARATORS = { alt: 'else', par: 'and', critical: 'option' };

class SequenceDiagram {
  constructor(reader) {
    this.reader = reader;
    this.lives = new Lives(reader);
    this.names = new Names();
    this.participants = new Map();
    this.boxes = [];
    this.openBoxes = [];
    this.body = [];
    this.blocks = [];
    this.active = [];
    this.lastMessage = null;
    this.activatesAlone = false;
  }

  participant(name) {
    const key = unquote(name);
    if (!this.participants.has(key)) {
      const participant = { id: this.names.idFor(key), label: toMermaidText(key), kind: 'participant', order: 0 };
      this.participants.set(key, participant);
    }
    return this.participants.get(key);
  }

  /** Also one that was used before the box. */
  putInBox(participant) {
    const box = this.openBoxes.at(-1);
    if (!box || box.hasOthers || participant.isInBox) return;
    box.members.push(participant);
    participant.isInBox = true;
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

  declare({ create, kind, first, second, stereotype, order, colour }, line) {
    // Both `"Long name" as X` and `X as "Long name"` are valid.
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const participant = this.participant(isLabelFirst ? second : first);
    this.putInBox(participant);
    if (second !== undefined) participant.label = toMermaidText(unquote(isLabelFirst ? first : second));
    const kindText = toMermaidText(withoutSpot(stereotype ?? ''));
    if (kindText) participant.label = stackTexts(`«${kindText}»`, participant.label);
    if (kind?.toLowerCase() === 'actor') participant.kind = 'actor';
    if (order !== undefined) participant.order = Number(order);
    if (colour) this.reader.lose(line, STYLING);
    if (create) this.lives.create(participant, line);
    return participant;
  }

  /** @param change the participant that starts or stops being active, as in { activates: participant } */
  write(text, change = {}) {
    const entry = { text, depth: this.blocks.length, ...change };
    this.body.push(entry);
    return entry;
  }

  /** A note that covers the whole diagram. Its ends are known when all the participants are. */
  writeAcross(text) {
    this.body.push({ across: text, depth: this.blocks.length });
  }

  end(name, side) {
    if (isParticipant(name)) return this.participant(name);
    if (!this.participants.has(OUTSIDE)) {
      const outside = this.participant(OUTSIDE);
      outside.label = 'outside';
      outside.order = side === 'left' ? -Infinity : Infinity;
    }
    return this.participant(OUTSIDE);
  }

  message(groups, line) {
    if (!isParticipant(groups.from) && !isParticipant(groups.to)) {
      this.reader.lose(line, 'it has no participant at its ends, so it is not drawn');
      return;
    }
    const isReversed = /[<\\/]/.test(groups.left) && !/[>\\/]/.test(groups.right);
    const left = this.end(groups.from, 'left');
    const right = groups.alias
      ? this.declare({ first: groups.to, second: groups.alias }, line)
      : this.end(groups.to, 'right');
    const [from, to] = isReversed ? [right, left] : [left, right];
    const text = groups.text ? toMermaidText(groups.text) : '';
    if (groups.marks.includes('**')) this.lives.create(to, line);
    if (groups.line.includes('#') || groups.colour) this.reader.lose(line, STYLING);
    this.writeMessage(from, mermaidArrow(groups), to, text);
    this.applyMarks(groups.marks, from, to, line);
  }

  writeMessage(from, arrow, to, text) {
    this.lives.message(this.write(`${from.id}${arrow}${to.id}: ${text || NO_TEXT}`), from, to);
    this.lastMessage = { from, to };
  }

  applyMarks(marks, from, to, line) {
    for (const mark of marks.match(/\+\+|--|\*\*|!!/g) ?? []) {
      if (mark === '++') this.activate(to, from);
      if (mark === '--') this.deactivate(from, line);
      if (mark === '!!') this.destroy(to, line);
    }
    if (this.activatesAlone && !marks.includes('++')) this.activate(to, from);
  }

  destroy(participant, line) {
    this.lives.end(participant, line);
    while (this.active.some((entry) => entry.participant === participant)) this.deactivate(participant, line);
  }

  activate(participant, caller) {
    this.lives.use(participant);
    this.active.push({ participant, caller });
    this.write(`activate ${participant.id}`, { activates: participant });
  }

  // Mermaid refuses to deactivate what is not active; PlantUML does not mind.
  deactivate(participant, line) {
    const index = this.active.findLastIndex((entry) => entry.participant === participant);
    if (index === -1) {
      if (this.lives.ended.has(participant)) return;
      this.reader.lose(line, 'it was not active');
      return;
    }
    this.active.splice(index, 1);
    this.write(`deactivate ${participant.id}`, { deactivates: participant });
  }

  returnToCaller(text, line) {
    const last = this.active.at(-1);
    const wasCalled = Boolean(last?.caller);
    if (!wasCalled && !this.lastMessage) {
      this.reader.lose(line, 'there is no message to return from');
      return;
    }
    const from = wasCalled ? last.participant : this.lastMessage.to;
    const to = wasCalled ? last.caller : this.lastMessage.from;
    this.writeMessage(from, '-->>', to, toMermaidText(text));
    if (wasCalled) this.deactivate(from, line);
  }

  openBlock(kind, written) {
    this.lives.leavePart();
    const text = toBlockText(written);
    const type = kind.toLowerCase();
    const isGroup = type === 'group' || type === 'partition';
    const opening = { text: isGroup ? `rect ${GREY}` : `${type} ${text}`.trimEnd(), depth: this.blocks.length };
    this.body.push(opening);
    this.blocks.push({ type, opening, text });
    this.reader.checkDepth(this.blocks);
    if (isGroup) this.writeAcross(toMermaidText(written) || 'group');
  }

  nextPart(text, line) {
    this.lives.leavePart();
    const block = this.blocks.at(-1);
    if (!block) {
      this.reader.lose(line, 'it is outside a block');
      return;
    }
    if (!SEPARATORS[block.type]) this.turnIntoAlt(block, line);
    this.body.push({ text: `${SEPARATORS[block.type]} ${text}`.trimEnd(), depth: this.blocks.length - 1 });
  }

  turnIntoAlt(block, line) {
    this.reader.lose(line, `Mermaid has no "else" in "${block.type}", so the block became "alt"`);
    block.opening.text = `alt ${block.type} ${block.text}`.trimEnd();
    block.type = 'alt';
  }

  closeBlock(line) {
    this.lives.leavePart();
    if (!this.blocks.pop()) this.reader.lose(line, 'there is no block to end');
    else this.write('end');
  }

  note({ side, who }, text) {
    const participants = who ? who.split(',').map((name) => this.participant(name.trim())) : [];
    const place = side.toLowerCase();
    for (const participant of participants) this.lives.use(participant);
    if (place === 'across') {
      this.writeAcross(text);
      return;
    }
    if (place === 'over' && participants.length > 0) {
      this.write(`Note over ${ends(participants)}: ${text}`);
      return;
    }
    const target = participants[0] ?? this.endOfLastMessage(place);
    if (target) this.write(`Note ${place} of ${target.id}: ${text}`);
    else this.writeAcross(text);
  }

  endOfLastMessage(place) {
    if (!this.lastMessage) return undefined;
    const { from, to } = this.lastMessage;
    const known = this.sorted();
    const isFromFirst = known.indexOf(from) <= known.indexOf(to);
    return isFromFirst === (place === 'left') ? from : to;
  }

  /** From left to right. Mermaid puts the ones that a message creates after the rest. */
  sorted() {
    const { created } = this.lives;
    const others = [...this.participants.values()].filter((participant) => !created.includes(participant));
    return [...others.sort((one, other) => compareOrder(one.order, other.order)), ...created];
  }

  toMermaid(settings) {
    while (this.blocks.length > 0) this.closeBlock();
    this.lives.finish();
    const participants = this.sorted().filter((participant) => !this.lives.created.includes(participant));
    const lines = [...heading('sequenceDiagram', settings.title), ...this.declarations(participants)];
    for (const entry of this.body) {
      const { text, across, depth } = entry;
      if (this.lives.isRepeated(entry, this.body)) continue;
      if (across !== undefined && participants.length === 0) continue;
      const content = across === undefined ? text : `Note over ${ends(participants)}: ${across}`;
      const indent = '  '.repeat(depth + 1);
      lines.push(...[...this.lives.before(entry, this.body), content].map((one) => `${indent}${one}`));
    }
    return lines.join('\n');
  }

  declarations(participants) {
    const lines = [];
    const written = new Set();
    for (const participant of participants) {
      if (written.has(participant)) continue;
      const box = this.boxes.find(({ members }) => members.includes(participant));
      if (!box) {
        lines.push(`  ${declaration(participant)}`);
        continue;
      }
      const members = participants.filter((candidate) => box.members.includes(candidate));
      lines.push(`  box ${box.colour} ${box.title}`.trimEnd());
      for (const member of members) {
        lines.push(`    ${declaration(member)}`);
        written.add(member);
      }
      lines.push('  end');
    }
    return lines;
  }
}

// Subtracting would give NaN for two equal infinities.
function compareOrder(one, other) {
  if (one === other) return 0;
  return one < other ? -1 : 1;
}

function ends(participants) {
  const first = participants[0].id;
  const last = participants.at(-1).id;
  return first === last ? first : `${first},${last}`;
}

function mermaidArrow({ left, line, right }) {
  const isDotted = line.replace(/\[.*?\]/g, '').length > 1;
  const dashes = isDotted ? '--' : '-';
  const heads = left + right;
  if (/x/.test(heads)) return `${dashes}x`;
  if (/[<\\/]/.test(left) && /[>\\/]/.test(right)) return `<<${dashes}>>`;
  if (/>>|<<|\\\\|\/\//.test(heads)) return `${dashes})`;
  return /[<>\\/]/.test(heads) ? `${dashes}>>` : `${dashes}>`;
}

const NOTE_PLACE = String.raw`(?<side>left|right|over|across)(?:\s+of)?`;
const NOTE_WHO = String.raw`(?:\s+(?<who>(?:${NAME})(?:\s*,\s*(?:${NAME}))*))?`;
const NOTE_START = String.raw`^(?:/\s*)?[hr]?note\s+${NOTE_PLACE}${NOTE_WHO}`
  + String.raw`(?:\s*${STEREOTYPE})?(?:\s*(?<colour>${COLOUR}))?`;
const NOTE_LINE = new RegExp(String.raw`${NOTE_START}\s*:\s*(?<text>.*)$`, 'iu');
const NOTE_BLOCK = new RegExp(`${NOTE_START}$`, 'iu');

function noteRules(diagram) {
  return [
    {
      pattern: NOTE_LINE,
      read: (groups, line, reader) => {
        if (groups.colour) reader.lose(line, STYLING);
        diagram.note(groups, toMermaidText(groups.text));
      },
    },
    {
      pattern: NOTE_BLOCK,
      read: (groups, line, reader) => {
        if (groups.colour) reader.lose(line, STYLING);
        diagram.note(groups, joinLines(reader.takeUntil(/^end ?[hr]?note$/i)));
      },
    },
    { pattern: /^==+(?<text>.*)$/, read: ({ text }) => diagram.writeAcross(dividerText(text)) },
    { pattern: /^\.\.\.+(?:(?<text>[^.].*?)(?<!\.)\.\.\.+)?$/,
      read: ({ text }) => diagram.writeAcross(delayText(text)) },
    { pattern: /^\|\|(?:\|+|\|*\d+\|+)$/, read: () => {} },
    {
      pattern: /^ref\s+over\s+(?<who>[^:]+):\s*(?<text>.*)$/i,
      read: ({ who, text }) => diagram.note({ side: 'over', who }, `ref#58; ${toMermaidText(text)}`),
    },
    {
      pattern: /^ref\s+over\s+(?<who>[^:]+)$/i,
      read: ({ who }, line, reader) => {
        const text = joinLines(reader.takeUntil(/^end ?ref$/i));
        diagram.note({ side: 'over', who }, `ref#58; ${text}`);
      },
    },
  ];
}

/** The text of `== Payment ==` is not the signs after it. */
function dividerText(text) {
  return toMermaidText(text.replace(/(?<!=)=+$/, ''));
}

function delayText(text) {
  return toMermaidText(text ?? '') || '...';
}

// A participant can be called Box or Loop too, as in: box -> loop : go
const NO_MESSAGE = String.raw`(?!\s*(?:<<?-+|-+>>?)\s*[^\s:])`;
const BLOCK = new RegExp(
  String.raw`^(?<kind>alt|opt|loop|par|break|critical|group|partition)${NO_MESSAGE}`
  + String.raw`(?<colours>(?:\s*#\w+)*)(?:\s+(?<text>.*))?$`,
  'i',
);
const BOX_TITLE = String.raw`[^\s#]+(?:\s+[^\s#]+)*`;
const BOX = new RegExp(
  String.raw`^box${NO_MESSAGE}(?:\s+(?<title>"[^"]*"|${BOX_TITLE}))?(?:\s*(?<colour>#\w+))?$`, 'i');

function blockRules(diagram) {
  return [
    {
      pattern: BLOCK,
      read: ({ kind, colours, text }, line, reader) => {
        if (colours) reader.lose(line, STYLING);
        diagram.openBlock(kind, text ?? '');
      },
    },
    {
      pattern: /^(?:else|also)(?<colour>\s*#\w+)?(?:\s+(?<text>.*))?$/i,
      read: ({ colour, text }, line, reader) => {
        if (colour) reader.lose(line, STYLING);
        diagram.nextPart(toBlockText(text ?? ''), line);
      },
    },
    {
      pattern: BOX,
      read: ({ title, colour }, line) => {
        diagram.openBox(toMermaidText(unquote(title ?? '')), backgroundOf(colour) ?? 'transparent', line);
      },
    },
    { pattern: /^end ?box$/i, read: () => { diagram.openBoxes.pop(); } },
    { pattern: /^end(?:\s+(?:alt|opt|loop|par|break|critical|group))?$/i, read: (_, line) => diagram.closeBlock(line) },
  ];
}

function activationRules(diagram) {
  const target = `(?<name>${NAME})`;
  return [
    {
      pattern: new RegExp(String.raw`^activate\s+${target}(?<colours>(?:\s*${COLOUR}(?:\s+${COLOUR})*)?)$`, 'iu'),
      read: ({ name, colours }, line, reader) => {
        if (colours) reader.lose(line, STYLING);
        diagram.activate(diagram.participant(name), diagram.lastMessage?.from);
      },
    },
    {
      pattern: new RegExp(String.raw`^deactivate\s+${target}$`, 'iu'),
      read: ({ name }, line) => diagram.deactivate(diagram.participant(name), line),
    },
    { pattern: /^deactivate$/i, read: (_, line) => diagram.deactivate(diagram.active.at(-1)?.participant, line) },
    {
      pattern: new RegExp(String.raw`^destroy\s+${target}$`, 'iu'),
      read: ({ name }, line) => diagram.destroy(diagram.participant(name), line),
    },
    { pattern: /^return(?:\s+(?<text>.*))?$/i, read: ({ text }, line) => diagram.returnToCaller(text ?? '', line) },
    { pattern: /^autoactivate\s+(?<value>on|off)$/i,
      read: ({ value }) => { diagram.activatesAlone = value.toLowerCase() === 'on'; } },
  ];
}

function numberRules(diagram) {
  return [
    { pattern: /^autonumber(?<numbers>(?:\s+\d+){0,2})$/i,
      read: ({ numbers }) => diagram.write(`autonumber${numbers}`) },
    { pattern: /^autonumber\s+stop$/i, read: () => diagram.write('autonumber off') },
    { pattern: /^autonumber\s+resume\b.*$/i, read: () => diagram.write('autonumber') },
    {
      pattern: /^autonumber\b/i,
      read: (_, line, reader) => {
        diagram.write('autonumber');
        reader.lose(line, 'Mermaid cannot format the numbers');
      },
    },
  ];
}

export function readSequence(reader) {
  const settings = {};
  const diagram = new SequenceDiagram(reader);
  reader.apply([
    ...commonRules(settings),
    ...noteRules(diagram),
    ...blockRules(diagram),
    ...activationRules(diagram),
    ...numberRules(diagram),
    { pattern: /^(newpage|hide|show)\b/i, read: (_, line) => reader.lose(line, STYLING) },
    { pattern: MESSAGE, read: (groups, line) => diagram.message(groups, line) },
    // Without a keyword a lone name is not a participant, but a statement that we do not know.
    {
      pattern: new RegExp(String.raw`^(?:create|${KINDS})\s`, 'i'),
      read: (_, line) => declareParticipant(diagram, line),
    },
  ]);
  return diagram.toMermaid(settings);
}

function declareParticipant(diagram, line) {
  const match = line.text.match(PARTICIPANT);
  if (match) diagram.declare(match.groups, line);
  else if (/\[$/.test(line.text)) declareLong(diagram, line);
  else diagram.reader.lose(line, NOT_UNDERSTOOD);
}

/** The label of `participant Shop [` is in the next lines, up to the one with a `]`. */
function declareLong(diagram, line) {
  const match = line.text.slice(0, -1).trim().match(PARTICIPANT);
  const lines = diagram.reader.takeUntil(/^\]$/).filter(({ text }) => !SEPARATOR_LINE.test(text));
  if (!match) {
    diagram.reader.lose(line, NOT_UNDERSTOOD);
    return;
  }
  diagram.declare(match.groups, line).label = joinLines(lines);
}
