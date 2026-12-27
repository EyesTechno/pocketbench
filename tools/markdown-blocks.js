// Writes in Markdown the blocks that html-blocks.js reads.
import { escapeLineStart, writeCodeBlock } from "./markdown-escape.js";
import { writeInline } from "./markdown-inline.js";
import { writeRows } from "./markdown-rows.js";

const BREAK = "  \n";
const RULE = "___"; // With dashes or asterisks it could be the start of a list.
const MOST_PADDING = 40; // Characters. Wider columns do not line up.

const writeLines = (text, separator) => text.split("\n").map(escapeLineStart).join(separator);

const isSpace = ({ text = " ", code = "", image }) => !image && !(text + code).trim();

// Two line breaks in a row are what separates two paragraphs.
function splitParagraphs(pieces) {
  const paragraphs = [[]];
  let breaks = 0;
  for (const piece of pieces) {
    if (piece.isBreak) breaks++;
    else if (!isSpace(piece)) {
      if (breaks > 1) paragraphs.push([]);
      else if (breaks) paragraphs.at(-1).push({ isBreak: true, marks: [] });
      breaks = 0;
    }
    if (!piece.isBreak && (!isSpace(piece) || !breaks)) paragraphs.at(-1).push(piece);
  }
  return paragraphs;
}

function writeText({ pieces }) {
  const paragraphs = splitParagraphs(pieces).map((paragraph) => writeLines(writeInline(paragraph).trim(), BREAK));
  return paragraphs.filter(Boolean).join("\n\n");
}

// Everything inside some blocks in one line, for a heading or a cell, with `separator` where there was a new line.
function writeInOneLine(blocks, separator) {
  const lines = blocks.flatMap((block) => {
    if (block.type === "text") return writeInline(block.pieces).trim().split("\n");
    if (block.type === "code") {
      const codes = block.text.split("\n").filter((line) => line.trim());
      return codes.map((code) => writeInline([{ code, marks: [] }]));
    }
    if (block.type === "list") return block.items.map((item) => `- ${writeInOneLine(item.blocks, separator)}`);
    if (block.type === "table")
      return [block.titles, ...block.rows].flat().map((cell) => writeInOneLine(cell.blocks, separator));
    return block.blocks ? [writeInOneLine(block.blocks, separator)] : [];
  });
  return lines.filter(Boolean).join(separator);
}

function writeHeading({ level, blocks }) {
  // Signs # at the end would be part of the mark.
  const text = writeInOneLine(blocks, " ").replace(/(?<=^|\s)#+$/, "\\$&");
  return text && `${"#".repeat(level)} ${text}`;
}

function writeTable({ titles, rows, sides }) {
  const cells = [titles, ...rows].map((row) =>
    row.map(({ blocks }) => writeInOneLine(blocks, "<br>").replaceAll("|", "\\|")),
  );
  return cells.flat().some(Boolean) ? writeRows(cells, sides, MOST_PADDING) : "";
}

// Only \n ends a line of Markdown. For ^ in a regular expression, a U+2028 inside a text does too.
const mapLines = (text, write) => text.split("\n").map(write).join("\n");
const prefixLines = (text, prefix) => mapLines(text, (line) => line && prefix + line);

function writeQuote({ blocks }) {
  const text = writeBlocks(blocks);
  return text && mapLines(text, (line) => (line ? `> ${line}` : ">"));
}

// Without blank lines between them, unless an item has more than a text and a list inside.
function isTight({ items }) {
  const goesTogether = ({ type, start }) => type === "list" && (start === null || start === 1);
  return items.every(({ blocks }) => blocks.slice(1).every(goesTogether));
}

// `isOther` asks for the other sign, because two lists in a row with the same one would be a single list.
function writeList(list, isOther) {
  const separator = isTight(list) ? "\n" : "\n\n";
  const items = list.items
    .map(({ blocks, isDone }) => ({ isDone, text: writeBlocks(blocks, separator) }))
    .filter(({ text, isDone }) => text || isDone !== undefined);
  const written = items.map(({ text, isDone }, i) => {
    const bullet = isOther ? "*" : "-";
    const mark = list.start === null ? bullet : `${list.start + i}${isOther ? ")" : "."}`;
    const task = isDone === undefined ? "" : `[${isDone ? "x" : " "}] `;
    return `${mark} ${task}${prefixLines(text, " ".repeat(mark.length + 1)).trimStart()}`.trimEnd();
  });
  return written.join(separator);
}

const WRITERS = {
  text: writeText,
  heading: writeHeading,
  code: ({ text, language }) => (text.trim() ? writeCodeBlock(text, language) : ""),
  quote: writeQuote,
  table: writeTable,
  rule: () => RULE,
};

export function writeBlocks(blocks, separator = "\n\n") {
  const written = [];
  let previous;
  let isOther = false;
  for (const block of blocks) {
    const isList = block.type === "list";
    const followsList = isList && previous?.type === "list" && (previous.start === null) === (block.start === null);
    const text = isList ? writeList(block, followsList && !isOther) : WRITERS[block.type](block);
    if (!text) continue;
    isOther = followsList && !isOther;
    previous = block;
    written.push(text);
  }
  return written.join(separator);
}
