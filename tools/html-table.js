// Reads a table of HTML for Markdown, whose tables only have rows of single cells.

const EMPTY = { blocks: [], side: "left" };

const isTitleRow = (row) =>
  row.parentNode.localName === "thead" || Array.from(row.cells).every((cell) => cell.localName === "th");

// A table inside another, or one with a single cell, is there to place things on the page.
function isLayout(table) {
  const cells = Array.from(table.rows).reduce((sum, row) => sum + row.cells.length, 0);
  return cells < 2 || table.getAttribute("role") === "presentation" || !!table.querySelector("table");
}

function sideOf(cell) {
  const style = /text-align:\s*(\w+)/i.exec(cell.getAttribute("style"))?.[1];
  const side = (style || cell.getAttribute("align") || "").toLowerCase();
  return side === "right" || side === "center" ? side : "left";
}

// Puts each cell in its column. One that takes several places leaves the others empty.
function readRows(table, readCell) {
  const rows = Array.from(table.rows, () => []);
  Array.from(table.rows).forEach((row, y) => {
    let x = 0;
    for (const cell of row.cells) {
      while (rows[y][x]) x++;
      // A height of 0 means down to the last row.
      const height = cell.rowSpan || rows.length;
      for (const below of rows.slice(y, y + height)) {
        for (let i = 0; i < cell.colSpan; i++) below[x + i] = EMPTY;
      }
      rows[y][x] = { blocks: readCell(cell), side: sideOf(cell) };
      x += cell.colSpan;
    }
  });
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  return rows.map((row) => Array.from({ length: width }, (_, x) => row[x] ?? EMPTY));
}

// Returns the blocks of a table, or null if it is not one of data. `readCell` gives the blocks of a cell.
export function readTable(table, readCell) {
  if (isLayout(table)) return null;
  const rows = readRows(table, readCell);
  const titles = isTitleRow(table.rows[0]) ? rows.shift() : rows[0].map(() => EMPTY);
  const sides = titles.map((title, x) => (title === EMPTY ? (rows[0]?.[x].side ?? "left") : title.side));
  const above = table.caption ? readCell(table.caption) : [];
  return [...above, { type: "table", titles, rows, sides }];
}
