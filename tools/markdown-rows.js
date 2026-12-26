// Writes the rows of a Markdown table, whose cells are already in Markdown.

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
