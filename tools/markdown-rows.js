// Reads and writes the rows of a Markdown table, whose cells are already in Markdown.

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const NARROWEST = 3; // For the dashes under the titles.

const widthOf = (text) => [...letters.segment(text)].length;

function pad(cell, { side, size }) {
  const free = Math.max(0, size - widthOf(cell));
  const left = { left: 0, right: free, center: Math.floor(free / 2) }[side];
  return " ".repeat(left) + cell + " ".repeat(free - left);
}

// The dashes under the title, with a colon at the side where the cells go.
function rule({ side, size }) {
  if (side === "center") return `:${"-".repeat(Math.max(1, size - 2))}:`;
  if (side === "right") return `${"-".repeat(Math.max(2, size - 1))}:`;
  return "-".repeat(Math.max(3, size));
}

const SEPARATOR = /(?<!\\)\|/; // Not the | of a cell, which is written \|.
const RULE = /^:?-+:?$/;

function splitRow(line) {
  const cells = line
    .trim()
    .split(SEPARATOR)
    .map((cell) => cell.trim());
  // The | at the ends of the row are optional, and do not make empty cells.
  if (!cells[0]) cells.shift();
  if (!cells.at(-1)) cells.pop();
  return cells;
}

function sideOfRule(cell) {
  if (cell.endsWith(":")) return cell.startsWith(":") ? "center" : "right";
  return "left";
}

// Returns the rows of a table, without the one of dashes, and the side of each column. Null if the text is not a table.
export function readRows(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2 || !lines.every((line) => line.includes("|"))) return null;
  const [titles, rule, ...others] = lines.map(splitRow);
  if (rule.length !== titles.length || !rule.every((cell) => RULE.test(cell))) return null;
  return { rows: [titles, ...others], sides: rule.map(sideOfRule) };
}

// `sides` has "left", "right" or "center" for each column. The cells get spaces up to the widest of their column, or up
// to `mostPadding`.
export function writeRows([titles, ...others], sides, mostPadding = Infinity) {
  const columns = sides.map((side, i) => {
    const widest = [titles, ...others].reduce((most, row) => Math.max(most, widthOf(row[i] || "")), NARROWEST);
    return { side, size: Math.min(widest, mostPadding) };
  });
  const writeLine = (cells) => `| ${cells.join(" | ")} |`;
  const writeRow = (row) => writeLine(columns.map((column, i) => pad(row[i] || "", column)));
  return [writeRow(titles), writeLine(columns.map(rule)), ...others.map(writeRow)].join("\n");
}
