// Finds the diagrams in a text and gives their lines without comments, each with its original line number.

const START = /^\s*@start(?<tag>\w+)/;
const END = /^\s*@end\w+/;
const COMMENT_LINE = /^\s*'/;
const FIRST_COMMENT = /^\s*\/'.*?'\//;
const COMMENT_START = /^\s*\/'.*$/;
const COMMENT_END = /^.*?'\//;
const ENDS_IN_BACKSLASH = /(^|[^\\])\\$/;
const OPEN_LABEL = /^\w+\s+\S+\s+as\s+"[^"]*$/;
// A note of several lines, `note right of Shop`, but not `note right of Shop : open` nor `note "open" as N`.
const NOTE_START = /^(?:floating\s+)?[hr]?note\b[^:"]*$/i;
const NOTE_END = /^end ?[hr]?note$/i;

/**
 * @returns {{ tag: string, isDeclared: boolean, lines: { text: string, number: number, indent: number }[] }[]}
 *   `indent` is the number of spaces and tabs before the text. A text without any `@start…` is one diagram that is not
 *   declared
 */
export function findDiagrams(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line, index) => ({ text: line, number: index + 1 }));
  const diagrams = [];
  let current = null;
  for (const line of lines) {
    const start = line.text.match(START);
    if (start) {
      current = { tag: start.groups.tag, isDeclared: true, lines: [] };
      diagrams.push(current);
    } else if (END.test(line.text)) {
      current = null;
    } else {
      current?.lines.push(line);
    }
  }
  const found = diagrams.length > 0 ? diagrams : [{ tag: 'uml', isDeclared: false, lines }];
  return found.map((diagram) => ({ ...diagram, lines: joinLongLines(removeComments(diagram.lines)) }));
}

function removeComments(lines) {
  const kept = [];
  let insideComment = false;
  for (const line of lines) {
    let text = line.text;
    if (insideComment) {
      if (!COMMENT_END.test(text)) continue;
      text = text.replace(COMMENT_END, '');
      insideComment = false;
    }
    if (COMMENT_LINE.test(text)) continue;
    text = withoutLastComment(text.replace(FIRST_COMMENT, ''));
    if (COMMENT_START.test(text)) {
      text = text.replace(COMMENT_START, '');
      insideComment = true;
    }
    const indent = text.length - text.trimStart().length;
    if (text.trim() !== '') kept.push({ text: text.trim(), number: line.number, indent });
  }
  return kept;
}

/** Takes away `/' why '/` at the end of a line. In the middle, `/'` is only text. */
function withoutLastComment(text) {
  const line = text.trimEnd();
  if (!line.endsWith("'/")) return text;
  const content = line.slice(0, -2);
  const endBefore = content.lastIndexOf("'/");
  const start = content.indexOf("/'", endBefore - 1);
  return start === -1 ? text : text.slice(0, start);
}

// A line goes on in the next one if it ends in a single backslash, or in a label whose quote is still open.
// A brace can be in the line after the one that it belongs to, but in a note it is text, as in an example of JSON.
function joinLongLines(lines) {
  const joined = [];
  let last = null;
  let isInNote = false;
  for (const { text, number, indent } of lines) {
    if (NOTE_START.test(text)) isInNote = true;
    if (NOTE_END.test(text)) isInNote = false;
    if (text === '{' && last && !isInNote) {
      last.pieces.push(' {');
      continue;
    }
    if (!last || last.separator === null) {
      last = { number, indent, pieces: [], separator: '' };
      joined.push(last);
    }
    addPiece(last, text);
  }
  return joined.map(({ number, indent, pieces }) => ({ text: pieces.join(''), number, indent }));
}

/** The separator is what goes before the next piece, or null if the line ends here. */
function addPiece(line, text) {
  const goesOn = ENDS_IN_BACKSLASH.test(text);
  line.pieces.push(line.separator, goesOn ? text.slice(0, -1) : text);
  // To look at the whole line after each piece would take too long, and only a quote can close the label.
  if (line.hasOpenLabel && text.includes('"')) line.hasOpenLabel = false;
  line.separator = goesOn ? '' : null;
  if (goesOn) return;
  line.hasOpenLabel ??= OPEN_LABEL.test(line.pieces.join(''));
  if (line.hasOpenLabel) line.separator = '\\n';
}

/** If there is a whole diagram in this text, and something more out of it. */
export function hasTextOutside(text) {
  let hasDiagram = false;
  let hasText = false;
  let isInside = false;
  for (const line of text.split('\n')) {
    if (isInside && END.test(line)) {
      hasDiagram = true;
      isInside = false;
    } else if (!isInside && START.test(line)) {
      isInside = true;
    } else if (!isInside && line.trim() !== '') {
      hasText = true;
    }
  }
  return hasDiagram && (hasText || isInside);
}
