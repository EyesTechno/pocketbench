// The notes of class, component and activity diagrams, which are all written the same way. State diagrams share only
// the note about a line.

import { COLOURS, STEREOTYPE } from './patterns.js';
import { STYLING } from './reader.js';
import { joinLines, toMermaidText } from './text.js';

const NOTE_END = /^end ?note$/i;

/**
 * @param name the pattern of a name in this kind of diagram
 * @param addNote receives the name of the note, if it has one, its text, and the name of what it is about with the
 *   line that says it. That name is null when the note is about the last thing before it, and undefined when it is
 *   about nothing.
 * @param addToLine see lineNoteRule
 */
export function noteRules({ name, addNote, addToLine = () => false }) {
  const side = '(?:left|right|top|bottom)';
  const start = String.raw`^(?:(?<floating>floating)\s+note(?:\s+${side})?|note\s+${side})`;
  const place = String.raw`${start}(?:\s+of\s+(?<who>${name}))?(?<colours>${COLOURS})(?:\s*${STEREOTYPE})?`;
  const alias = String.raw`as\s+(?<alias>[\p{L}\p{N}_.]+)(?<colours>${COLOURS})`;
  const subject = ({ floating, who }) => (floating ? undefined : who ?? null);
  return [
    lineNoteRule(addToLine),
    rule(String.raw`${place}\s*:(?!:)\s*(?<text>.*)$`, (groups, line) => {
      addNote({ text: toMermaidText(groups.text), about: subject(groups), line });
    }),
    rule(`${place}$`, (groups, line, reader) => {
      addNote({ text: takeText(reader), about: subject(groups), line });
    }),
    rule(String.raw`^note\s+"(?<text>.*)"\s+${alias}$`, (groups) => {
      addNote({ name: groups.alias, text: toMermaidText(groups.text) });
    }),
    rule(String.raw`^note\s+${alias}$`, (groups, line, reader) => {
      addNote({ name: groups.alias, text: takeText(reader) });
    }),
  ];
}

/** The rule for a note about the last line. `addToLine` receives its text, and says if there is a line. */
export function lineNoteRule(addToLine) {
  const pattern = String.raw`^note\s+(?:\w+\s+)?on\s+link(?<colours>${COLOURS})(?:\s*:\s*(?<text>.*))?$`;
  return rule(pattern, ({ text }, line, reader) => {
    const note = text === undefined ? takeText(reader) : toMermaidText(text);
    if (!addToLine(note)) reader.lose(line, 'there is no line for this note');
  });
}

function rule(pattern, read) {
  return {
    pattern: new RegExp(pattern, 'iu'),
    read: (groups, line, reader) => {
      if (groups.colours) reader.lose(line, STYLING);
      read(groups, line, reader);
    },
  };
}

function takeText(reader) {
  return joinLines(reader.takeUntil(NOTE_END));
}
