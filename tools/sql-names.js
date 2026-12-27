// Finds the words of SQL that are names in one text. Their capitals matter: the name of a column in the result has
// them, and ClickHouse, for example, does not find default.users if it is DEFAULT.users.
import { WORDS } from "./sql-clauses.js";
import { isComment } from "./sql-spaces.js";

// After AS, these start a command: CREATE TABLE a AS SELECT ...
const AFTER_AS = new Set(["alter", "create", "delete", "drop", "insert", "on", "select", "with"]);

// The name in: price AS offset, ...
function isAlias({ low }, next) {
  if (AFTER_AS.has(low)) return false;
  return !next || next.kind === "end" || /^[,;)]$/.test(next.value) || WORDS.has(next.low);
}

// ClickHouse has functions, formats and types with the name of a word of SQL: any(price), view(...), FORMAT Null,
// ENGINE = Join and TYPE set(2).
function isOfClickHouse({ low }, before, earlier, next) {
  if (before.low === "format") return low === "null" || low === "values";
  if (before.value === "=" && earlier?.low === "engine") return true;
  if (next?.value !== "(") return false;
  // a = ANY (...) and a LIKE ANY (...) are not functions.
  if (low === "any") return before.kind !== "operator" && !/^i?like$/.test(before.low);
  return low === "view" || (low === "set" && before.low === "type");
}

function isName(pieces, at) {
  const [earlier, before, piece, next] = [pieces[at - 2], pieces[at - 1], pieces[at], pieces[at + 1]];
  if (!WORDS.has(piece.low)) return false;
  if (next?.value === "." && !next.space) return true;
  if (!before) return false;
  return before.low === "as" ? isAlias(piece, next) : isOfClickHouse(piece, before, earlier, next);
}

// The names, in small letters. A word that is a name in one place can be the same name in others.
export function namesIn(tokens) {
  const pieces = tokens.filter((token) => !isComment(token));
  return new Set(pieces.filter((_, at) => isName(pieces, at)).map(({ low }) => low));
}
