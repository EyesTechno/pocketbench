// The statements that mean the same in every kind of diagram.

import { STYLING } from './reader.js';
import { asOneText, toPlainText, unquoteWhole } from './text.js';

// A class or a participant can be called Title or Header too, as in: Header "1" --> Page
const NO_ARROW = String.raw`(?!(?:"[^"]*"\s*)?(?=\S*(?:--|->|\.\.))\S*\s)`;

/** After a word that is a command, and not the name of something, as in: hide --> show, or hide : text */
export const COMMAND_END = String.raw`(?:\s+${NO_ARROW}(?!:)|$)`;

export const HIDE = new RegExp(String.raw`^(?:hide|show|remove|restore)${COMMAND_END}`, 'i');

const loseAs = (reason) => (_, line, reader) => reader.lose(line, reason);

function skipBlock(end, reason) {
  return (_, line, reader) => {
    reader.lose(line, reason);
    reader.takeUntil(end);
  };
}

// `skinparam` blocks can have others inside.
function skipBraces(_, line, reader) {
  reader.lose(line, STYLING);
  for (let depth = 1; depth > 0;) {
    const { text } = reader.next() ?? { text: null };
    if (text === null) return;
    if (text.endsWith('{')) depth += 1;
    if (text.startsWith('}')) depth -= 1;
  }
}

/** @param settings receives `title` and `direction` */
export function commonRules(settings) {
  return [
    {
      pattern: new RegExp(String.raw`^title(?:\s*:\s*|\s+${NO_ARROW})(?<text>\S.*)$`, 'i'),
      read: ({ text }) => { settings.title = toPlainText(unquoteWhole(text)); },
    },
    {
      pattern: /^title$/i,
      read: (_, line, reader) => { settings.title = toPlainText(asOneText(reader.takeUntil(/^end ?title$/i))); },
    },
    { pattern: /^left to right direction$/i, read: () => { settings.direction = 'LR'; } },
    { pattern: /^top to bottom direction$/i, read: () => { settings.direction = 'TB'; } },
    { pattern: /^skinparam\b.*\{$/i, read: skipBraces },
    { pattern: /^<style>/i, read: skipBlock(/^<\/style>/i, STYLING) },
    { pattern: /^sprite\b.*\{$/i, read: skipBlock(/^\}$/, STYLING) },
    { pattern: /^skin\s+\w+$/i, read: loseAs(STYLING) },
    {
      pattern: new RegExp(`^(?:skinparam|scale|sprite|!theme|!pragma|!option|allow_?mixing)${COMMAND_END}`, 'i'),
      read: loseAs(STYLING),
    },
    { pattern: /^(hide|show)\s+(empty|circle|footbox|stereotype|unlinked|members?|methods?|fields?|attributes?)\b/i,
      read: loseAs(STYLING) },
    { pattern: /^mainframe\b/i, read: loseAs('Mermaid has no frame around the diagram') },
    {
      pattern: /^legend(?:\s+(?:left|right|top|bottom|center))*$/i,
      read: skipBlock(/^end ?legend$/i, 'Mermaid has no legend'),
    },
    { pattern: /^(center |left |right )?(header|footer)$/i,
      read: skipBlock(/^end ?(header|footer)$/i, 'Mermaid has no header or footer') },
    {
      pattern: new RegExp(
        String.raw`^(?:center |left |right )?(?:header|footer|caption)(?:\s*:|\s+${NO_ARROW}\S)`, 'i'),
      read: loseAs('Mermaid has no header, footer or caption'),
    },
  ];
}

/** The first lines of every diagram: its title and its type. */
export function heading(type, title) {
  if (!title) return [type];
  return ['---', `title: ${JSON.stringify(title)}`, '---', type];
}
