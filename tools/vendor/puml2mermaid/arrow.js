// Reads the arrows between two things, as in: User "1" *-left-> "many" Order : places
// Sequence diagrams have other arrows and read them on their own.

import { COLOURS, STEREOTYPE_TEXT } from './patterns.js';
import { unquoteWhole } from './text.js';

// Ends that are letters or digits need a space next to them, or they would be part of the name.
const LEFT_END = String.raw`<\|\||<\||<<|<|\*|\+|\^|#|\}\||\}o|\}|\|\||\|o|\(\)|\)|\(|(?<=[\s"\])])[xo0]`;
const RIGHT_END = String.raw`\|\|>|\|>|>>|>|\*|\+|\^|#|\|\{|o\{|\{|\|\||o\||\(\)|\(|\)|[xo0](?=[\s"(\[:])`;
export const WAY = '[Ll][Ee][Ff][Tt]|[Rr][Ii][Gg][Hh][Tt]|[Uu][Pp]|[Dd][Oo][Ww][Nn]|le|ri|do|[lrudLRUD]';
// The sign of an interface in the middle of a line, as in: Phone -(0- Charger
const SOCKET = String.raw`\(0\)|\(0|0\)|\(|\)|0`;
const STYLE = String.raw`\[[^\]]*\]`;
const DASHES = '[-.=~]+(?![-.=~])';
// In `A -up|> B` a direction is next to the end of the arrow, but in `A --user` the u is part of the name.
const DIRECTION = String.raw`(?:${WAY})(?:${STYLE})?(?:${DASHES}|(?=[|>*+#^]))`;
const MIDDLE = [
  String.raw`${STYLE}(?:${WAY})?(?:${STYLE})?(?:${DASHES})?`,
  DIRECTION,
  `(?:${SOCKET})${DASHES}`,
].join('|');
const BODY = `${DASHES}(?:${MIDDLE})?`;

// The counts can be in the label too: `A --> B : "1" has "many"`.
const LABEL_WITH_COUNTS = /^(?:"(?<from>[^"]+)")?(?<words>[^"]+)(?:"(?<to>[^"]+)")?$/;

// `contains >` says with a little triangle in which direction to read it.
const READING_DIRECTION = /^[<>]\s+|(?<!\s)\s+[<>]$/g;

export const NO_END = 'Mermaid does not have this end of a line';
export const NO_READING_DIRECTION = 'Mermaid has no triangle for the direction in which the text is read';

/**
 * The texts on a line: the counts at its ends, and between them its stereotype, such as «include», and its label.
 * @returns {{ fromCount?: string, words: string, toCount?: string, hasDirection: boolean }}
 */
export function relationTexts({ fromCount, toCount, stereotype, label = '' }) {
  const plain = label.replace(READING_DIRECTION, '');
  const hasCounts = fromCount !== undefined || toCount !== undefined;
  const { from, words, to } = (!hasCounts && plain.match(LABEL_WITH_COUNTS)?.groups) || { words: plain };
  const kind = stereotype ? `«${stereotype.trim()}»` : '';
  return {
    fromCount: fromCount ?? from,
    words: [kind, unquoteWhole(words.trim())].filter(Boolean).join(' '),
    toCount: toCount ?? to,
    hasDirection: plain !== label,
  };
}

/** A pattern for a whole line. `name` says how the things of this kind of diagram are written. */
export function relationPattern(name) {
  const from = String.raw`(?<from>${name})\s*(?:"(?<fromCount>[^"]*)"\s*)?`;
  const arrow = `(?<left>${LEFT_END})?(?<body>${BODY})(?<right>${RIGHT_END})?`;
  const to = String.raw`\s*(?:"(?<toCount>[^"]*)"\s*)?(?<to>${name})`;
  const ending = String.raw`(?<colours>${COLOURS})(?:\s*<<(?<stereotype>${STEREOTYPE_TEXT})>>)?`
    + String.raw`(?<lastColours>${COLOURS})\s*(?::\s*(?<label>.*))?`;
  return new RegExp(`^${from}${arrow}${to}${ending}$`, 'u');
}

/** If the line has a colour or a width, which only flowcharts can keep. Only there `==>` is thicker than `-->`. */
export function hasStyle({ body, colours, lastColours }) {
  return /#|bold|thickness/.test(body) || Boolean(colours || lastColours);
}

const withoutStyle = (body) => body.replace(/\[.*?\]/g, '');

/** If the line has the sign of an interface in its middle, as in `-(0-`. */
export function hasSocket({ body }) {
  return /[()0]/.test(withoutStyle(body));
}

/** If something in the line is not a plain arrow, as the end of `--|>`. */
export function hasOtherEnds({ left = '', body, right = '' }) {
  return !/^<{0,2}$/.test(left) || !/^>{0,2}$/.test(right) || hasSocket({ body });
}

export function describeBody(body) {
  return {
    isDotted: /[.~]/.test(withoutStyle(body)) || /dashed|dotted/.test(body),
    isThick: body.includes('=') || /bold|thickness/.test(body),
    isHidden: /hidden/.test(body),
  };
}
