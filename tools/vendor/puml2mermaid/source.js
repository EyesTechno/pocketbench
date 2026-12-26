// Finds the diagrams in a text and gives their lines without comments, each with its original line number.

const START = /^\s*@start(?<tag>\w+)/;
const END = /^\s*@end\w+/;
const COMMENT_LINE = /^\s*'/;
// In the middle of a line `/'` is only text.
const INLINE_COMMENT = /^\s*\/'.*?'\/|\/'(?:(?!'\/).)*'\/\s*$/g;
const COMMENT_START = /^\s*\/'.*$/;
const COMMENT_END = /^.*?'\//;
const ENDS_IN_BACKSLASH = /(^|[^\\])\\$/;
const OPEN_LABEL = /^\w+\s+\S+\s+as\s+"[^"]*$/;

/** @returns {{ tag: string, lines: { text: string, number: number }[] }[]} */
export function findDiagrams(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line, index) => ({ text: line, number: index + 1 }));
  const diagrams = [];
  let current = null;
  for (const line of lines) {
    const start = line.text.match(START);
    if (start) {
      current = { tag: start.groups.tag, lines: [] };
      diagrams.push(current);
    } else if (END.test(line.text)) {
      current = null;
    } else {
      current?.lines.push(line);
    }
  }
  const found = diagrams.length > 0 ? diagrams : [{ tag: 'uml', lines }];
  return found.map((diagram) => ({ tag: diagram.tag, lines: joinLongLines(removeComments(diagram.lines)) }));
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
    text = text.replace(INLINE_COMMENT, '');
    if (COMMENT_START.test(text)) {
      text = text.replace(COMMENT_START, '');
      insideComment = true;
    }
    if (text.trim() !== '') kept.push({ text: text.trim(), number: line.number });
  }
  return kept;
}

// A line goes on in the next one if it ends in a single backslash, or in a label whose quote is still open.
// A brace can be in the line after the one that it belongs to.
function joinLongLines(lines) {
  const joined = [];
  let separator = null;
  for (const line of lines) {
    if (line.text === '{' && joined.length > 0) {
      joined.at(-1).text += ' {';
      continue;
    }
    if (separator === null) joined.push({ ...line });
    else joined.at(-1).text += separator + line.text;
    const last = joined.at(-1);
    separator = null;
    if (ENDS_IN_BACKSLASH.test(last.text)) {
      last.text = last.text.slice(0, -1);
      separator = '';
    } else if (OPEN_LABEL.test(last.text)) {
      separator = '\\n';
    }
  }
  return joined;
}
