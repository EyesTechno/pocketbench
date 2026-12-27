import { fail } from "./fail.js";

const count = (line, mark) => line.split(mark).length - 1;

// The separator that appears most in the first line, ignoring quoted text.
export function guessSeparator(text) {
  const first =
    text
      .replace(/"(?:[^"]|"")*"/g, "")
      .split(/\r?\n/)
      .find((line) => line.trim()) || "";
  return [",", ";", "\t", "|"].reduce((best, mark) => (count(first, mark) > count(first, best) ? mark : best));
}

// Excel starts a file with "sep=;" to say its separator. It is not a row.
const SEPARATOR_LINE = /^sep=(.)(?:\r\n?|\n|$)/i;

// RFC 4180, for any separator and line ending. Returns [{ line, cells }], without blank lines.
export function parseCsv(input, separator) {
  const text = input.replace(/^\uFEFF/, "");
  const [declaration = "", declared] = SEPARATOR_LINE.exec(text) || [];
  const mark = separator || declared || guessSeparator(text);
  const rows = [];
  let at = declaration.length;
  let line = declaration ? 2 : 1;

  const isCellEnd = () => at >= text.length || text[at] === mark || text[at] === "\n" || text[at] === "\r";

  // A value in quotes, where "" is one quote.
  function readQuoted(rowLine) {
    let cell = "";
    do {
      at++;
      const end = text.indexOf('"', at);
      if (end < 0) {
        throw fail(
          `Line ${rowLine}: a quoted value never closes.`,
          `Línea ${rowLine}: hay un valor entre comillas sin cerrar.`,
        );
      }
      cell += text.slice(at, end);
      at = end + 1;
      if (text[at] === '"') cell += '"';
    } while (text[at] === '"');
    line += count(cell, "\n");
    if (!isCellEnd()) {
      throw fail(
        `Line ${line}: there is text after the closing quote.`,
        `Línea ${line}: hay texto después de las comillas de cierre.`,
      );
    }
    return cell;
  }

  function readPlain() {
    const start = at;
    while (!isCellEnd()) at++;
    return text.slice(start, at);
  }

  while (at < text.length) {
    const row = { line, cells: [] };
    let hasQuotes = false;
    let hasMore = true;
    while (hasMore) {
      const isQuoted = text[at] === '"';
      hasQuotes ||= isQuoted;
      row.cells.push(isQuoted ? readQuoted(row.line) : readPlain());
      hasMore = at < text.length && text[at] === mark;
      if (hasMore) at++;
    }
    if (text[at] === "\r") at++;
    if (text[at] === "\n") at++;
    line++;
    if (hasQuotes || row.cells.length > 1 || row.cells[0].trim()) rows.push(row);
  }
  return rows;
}
