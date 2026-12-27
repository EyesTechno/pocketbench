// Reads SQL without knowing which database it is for.
import { BIGQUERY_QUOTES, MYSQL_QUOTES, split, STANDARD_QUOTES } from "./sql-split.js";

const isQuoted = ({ kind, value }) => (kind === "text" || kind === "name") && /['"`]$/.test(value);

// If a quote closes in the wrong place, what comes next is stuck to it, as the s in 'it\'s', or is a \ on its own.
function isLikely(piece, next) {
  if (piece.kind === "mark" && piece.value === "\\") return false;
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
