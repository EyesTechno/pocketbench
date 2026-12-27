// Writes the text of a paragraph in Markdown: pieces with marks, as html-blocks.js gives them.
import { escapeText, writeAddress, writeCode, writeTitle } from "./markdown-escape.js";

const DELIMITERS = { strong: "**", em: "*", del: "~~" };
// Programs do not agree about signs such as € and 🎉, so inside a mark they count as signs, and outside they do not.
const SIGN = /[\p{P}\p{S}]/u;
const SPACE_OR_SIGN = /[\s\p{P}!-/:-@[-`{-~]/u;

// What HTML takes as space. A fixed one, &nbsp;, is a character like the others.
const SPACES = /[ \t\n\r\f]+/g;
const AROUND_WORDS = /^([ \t\n\r\f]*)([^]*?)([ \t\n\r\f]*)$/;

const isSame = (a, b) => (a.kind === "link" ? a === b : a.kind === b.kind);

// How many marks two pieces share, from the outside in.
function countShared(a, b) {
  const different = a.findIndex((mark, i) => !b[i] || !isSame(mark, b[i]));
  return different < 0 ? a.length : different;
}

// Bold inside bold is only bold.
const withoutRepeated = (marks) => marks.filter((mark, i) => marks.findIndex((other) => isSame(mark, other)) === i);

// Leaves one space where a browser draws one, outside the marks: "a<b> b </b>" is "a **b**".
function placeSpaces(pieces) {
  const placed = [];
  let isSpaced = true;
  let hasSpace = false;
  const add = (piece) => {
    const marks = withoutRepeated(piece.marks);
    if (hasSpace && !isSpaced && !piece.isBreak) {
      const shared = marks.slice(0, countShared(marks, placed.at(-1).marks));
      placed.push({ text: " ", marks: shared });
    }
    placed.push({ ...piece, marks });
    isSpaced = !!piece.isBreak;
    hasSpace = false;
  };
  for (const piece of pieces) {
    const kind = ["text", "code"].find((name) => piece[name] !== undefined);
    if (!kind) {
      add(piece);
      continue;
    }
    const [, before, words, after] = AROUND_WORDS.exec(piece[kind]);
    hasSpace ||= before !== "";
    if (words) add({ ...piece, [kind]: words.replace(SPACES, " ") });
    hasSpace ||= after !== "";
  }
  return placed;
}

// Joins the texts that go together, because what has to be escaped depends on what is beside it, and the codes, because
// their signs cannot touch.
function joinTexts(pieces) {
  const joined = [];
  for (const piece of pieces) {
    const last = joined.at(-1);
    const isInSameMarks =
      last?.marks.length === piece.marks.length && countShared(last.marks, piece.marks) === piece.marks.length;
    const kind = ["text", "code"].find((name) => last?.[name] !== undefined && piece[name] !== undefined);
    if (kind && isInSameMarks) last[kind] += piece[kind];
    else joined.push({ ...piece });
  }
  return joined;
}

// The pieces with the start and the end of each mark between them: { mark, isStart, pair }. Both ends share `pair`.
function addMarks(pieces) {
  const parts = [];
  const open = [];
  const closeTo = (count) => {
    while (open.length > count) parts.push({ ...open.pop(), isStart: false });
  };
  for (const piece of pieces) {
    closeTo(
      countShared(
        open.map(({ mark }) => mark),
        piece.marks,
      ),
    );
    for (const mark of piece.marks.slice(open.length)) {
      const start = { mark, isStart: true, pair: {} };
      open.push(start);
      parts.push(start);
    }
    parts.push(piece);
  }
  closeTo(0);
  return parts;
}

function writeMark({ mark, isStart, pair }) {
  if (mark.kind === "link") return isStart ? "[" : `](${writeAddress(mark.href)}${writeTitle(mark.title)})`;
  if (DELIMITERS[mark.kind] && !pair.needsTag) return DELIMITERS[mark.kind];
  return isStart ? `<${mark.kind}>` : `</${mark.kind}>`;
}

function writePiece(piece, options) {
  if (piece.isBreak) return "\n";
  if (piece.code !== undefined) return writeCode(piece.code);
  if (piece.text !== undefined) return escapeText(piece.text, options);
  const { src, alt, title } = piece.image;
  const words = escapeText(alt.replace(SPACES, " ").trim(), { isInLink: true });
  return `![${words}](${writeAddress(src)}${writeTitle(title)})`;
}

// The nearest text that is not empty, looking from `at` to one side, or a space at the end of the paragraph.
function nearest(texts, at, step) {
  let i = at;
  while (texts[i] === "") i += step;
  return [...(texts[i] ?? " ")].at(step > 0 ? 0 : -1);
}

// Asterisks only work beside a word, and not between letters if they touch a sign: a**(b)**c is not bold. They also
// need the ones that start and the ones that end to be apart. `texts` has what each part writes.
function findBroken(parts, texts) {
  const delimiterOf = (i) => (parts[i]?.mark && /^[*~]/.test(texts[i]) ? texts[i][0] : "");
  const broken = [];
  for (let start = 0; start < parts.length; start++) {
    const sign = delimiterOf(start);
    if (!sign) continue;
    let end = start + 1;
    while (delimiterOf(end) === sign) end++;
    const run = parts.slice(start, end);
    const before = nearest(texts, start - 1, -1);
    const after = nearest(texts, end, 1);
    const [inside, outside] = run[0].isStart ? [after, before] : [before, after];
    const works = !/\s/.test(inside) && (!SIGN.test(inside) || SPACE_OR_SIGN.test(outside));
    if (!works) broken.push(...run);
    else broken.push(...run.filter(({ isStart }) => isStart !== run[0].isStart));
    start = end - 1;
  }
  return broken;
}

// <a href="https://example.com">https://example.com</a> is <https://example.com>.
function isAddress(parts, i) {
  const [start, piece, end] = parts.slice(i, i + 3);
  if (start.mark?.kind !== "link" || !start.isStart || end?.pair !== start.pair || start.mark.title) return false;
  return piece.text === start.mark.href && /^https?:\/\/[^\s<>]+$/i.test(piece.text);
}

function shortenAddresses(parts) {
  const short = [];
  for (let i = 0; i < parts.length; i++) {
    if (!isAddress(parts, i)) {
      short.push(parts[i]);
      continue;
    }
    short.push({ written: `<${parts[i].mark.href}>` });
    i += 2;
  }
  return short;
}

function writeParts(parts) {
  const tildes = parts.map(({ text = "" }) => text.split("~").length - 1);
  const isDeleted = parts.some(({ mark }) => mark?.kind === "del");
  const hasTildes = isDeleted || tildes.reduce((sum, count) => sum + count, 0) > 1;
  let links = 0;
  const texts = parts.map((part, i) => {
    if (part.written) return part.written;
    if (part.mark?.kind === "link") links += part.isStart ? 1 : -1;
    if (part.mark) return writeMark(part);
    const next = parts[i + 1];
    const isBeforeLink = next?.mark?.kind === "link" && next.isStart;
    return writePiece(part, { hasTildes, isInLink: links > 0, isLast: !next || !!next.isBreak, isBeforeLink });
  });
  // A tag in place of some asterisks can be what others needed, or what breaks them.
  for (;;) {
    const broken = findBroken(parts, texts);
    if (!broken.length) return texts.join("");
    for (const { pair } of broken) pair.needsTag = true;
    parts.forEach((part, i) => {
      if (part.mark) texts[i] = writeMark(part);
    });
  }
}

// Returns the text with a \n for each line break. Nothing in it can be taken for a mark, but the start of a line can.
export function writeInline(pieces) {
  const placed = placeSpaces(pieces);
  return writeParts(shortenAddresses(addMarks(joinTexts(placed))));
}
