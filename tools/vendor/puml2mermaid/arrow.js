// Reads the arrows between two things, as in: User "1" *-left-> "many" Order : places
// Sequence diagrams have other arrows and read them on their own.

import { COLOURS, STEREOTYPE_TEXT } from './patterns.js';

// Ends that are letters or digits need a space next to them, or they would be part of the name.
const LEFT_END = String.raw`<\|\||<\||<<|<|\*|\+|\^|#|\}\||\}o|\}|\|\||\|o|\(\)|\)|\(|(?<=[\s"\])])[xo0]`;
const RIGHT_END = String.raw`\|\|>|\|>|>>|>|\*|\+|\^|#|\|\{|o\{|\{|\|\||o\||\(\)|\(|\)|[xo0](?=[\s"(\[:])`;
const WAY = '[Ll][Ee][Ff][Tt]|[Rr][Ii][Gg][Hh][Tt]|[Uu][Pp]|[Dd][Oo][Ww][Nn]|le|ri|do|[lrudLRUD]';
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

/** The words on a line: its stereotype, such as «include», and its label. */
export function relationText({ stereotype, label = '' }) {
  // `contains >` says with a little triangle in which direction to read it.
  const words = label.replace(/^[<>]\s+|(?<!\s)\s+[<>]$/g, '');
  return [stereotype && `«${stereotype.trim()}»`, words].filter(Boolean).join(' ');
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

/** If the line has a colour, which only flowcharts can keep. */
export function hasColour({ body, colours, lastColours }) {
  return body.includes('#') || Boolean(colours || lastColours);
}

export function describeBody(body) {
  return {
    isDotted: /[.~]/.test(body.replace(/\[.*?\]/g, '')) || /dashed|dotted/.test(body),
    isThick: body.includes('=') || /bold|thickness/.test(body),
    isHidden: /hidden/.test(body),
  };
}
