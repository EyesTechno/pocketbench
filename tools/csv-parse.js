import { fail } from "./fail.js";

const count = (line, mark) => line.split(mark).length - 1;

// The separator that appears most in the first line, ignoring quoted text.
export function guessSeparator(text) {
  const first = text.replace(/"(?:[^"]|"")*"/g, "").split(/\r?\n/).find((l) => l.trim()) || "";
  return [",", ";", "\t", "|"].reduce((best, mark) => (count(first, mark) > count(first, best) ? mark : best));
}

// RFC 4180, for any separator and line ending. Returns [{ line, cells }], without blank lines.
export function parseCsv(input, separator) {
  const text = input.replace(/^\uFEFF/, ""), mark = separator || guessSeparator(text);
  const rows = [];
  let at = 0, line = 1;
  while (at < text.length) {
    const row = { line, cells: [] };
    let quoted = false;
    for (;;) {
      if (text[at] === '"') {
        quoted = true;
        let cell = "";
        for (at++; ;) {
          const end = text.indexOf('"', at);
          if (end < 0) throw fail(`Line ${row.line}: a quoted value never closes.`, `Línea ${row.line}: hay un valor entre comillas sin cerrar.`);
          cell += text.slice(at, end);
          at = end + 1;
          if (text[at] !== '"') break;
          cell += '"'; at++;
        }
        line += count(cell, "\n");
        if (at < text.length && text[at] !== mark && text[at] !== "\n" && text[at] !== "\r") throw fail(`Line ${line}: there is text after the closing quote.`, `Línea ${line}: hay texto después de las comillas de cierre.`);
        row.cells.push(cell);
      } else {
        const start = at;
        while (at < text.length && text[at] !== mark && text[at] !== "\n" && text[at] !== "\r") at++;
        row.cells.push(text.slice(start, at));
      }
      if (at < text.length && text[at] === mark) { at++; continue; }
      break;
    }
    if (text[at] === "\r") at++;
    if (text[at] === "\n") at++;
    line++;
    if (quoted || row.cells.length > 1 || row.cells[0].trim()) rows.push(row);
  }
  return rows;
}
