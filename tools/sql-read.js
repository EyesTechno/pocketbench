// Reads SQL without knowing which database it is for.
import { isComment } from "./sql-spaces.js";
import { BIGQUERY_QUOTES, MYSQL_QUOTES, split, STANDARD_QUOTES } from "./sql-split.js";

const isQuoted = ({ kind, value }) => (kind === "text" || kind === "name") && /['"`]$/.test(value);

// If a quote closes in the wrong place, what comes next is stuck to it, as the s in 'it\'s', or is a \ on its own.
function isLikely(piece, next) {
  if ((piece.kind === "mark" || piece.kind === "end") && piece.value.startsWith("\\")) return false;
  // Nobody starts a name with a quote: it is a text of BigQuery.
  if (piece.kind === "name" && piece.value.startsWith('"""')) return false;
  if (!next || next.space) return true;
  if (isQuoted(piece)) return next.kind !== "word" && next.kind !== "number" && !isQuoted(next);
  return piece.kind !== "word" || !next.value.startsWith('"');
}

// The pieces of a text, or null if a quote or a comment has no end.
export function read(sql) {
  let first = null;
  for (const quotes of [STANDARD_QUOTES, MYSQL_QUOTES, BIGQUERY_QUOTES]) {
    const pieces = split(sql, quotes);
    if (pieces?.every((piece, i) => isLikely(piece, pieces[i + 1]))) return pieces;
    first ??= pieces;
  }
  return first;
}

// A list on one line, such as [1, 2], can be taken for a name of SQL Server, and on several lines it cannot.
function openBrackets(piece) {
  const isInBrackets = piece.kind === "name" && piece.value.startsWith("[");
  const inside = isInBrackets ? read(piece.value.slice(1)) : null;
  return inside ? [{ value: "[" }, ...inside] : [piece];
}

// In a # b, the b was not a comment if there was more in the same line, and now it is alone.
const openUnsure = (piece) => (piece.isUnsure ? [{ value: "#" }, ...split(piece.value.slice(1))] : [piece]);

// What a database reads: everything but the comments, the spaces and the size of the words.
export function meaning(sql) {
  const pieces = read(sql)
    ?.flatMap(openBrackets)
    .flatMap(openUnsure)
    .filter((piece) => !isComment(piece));
  return JSON.stringify(pieces?.map(({ value, low }) => low || value));
}
