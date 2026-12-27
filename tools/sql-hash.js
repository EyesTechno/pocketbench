// Says when a # starts a comment, as in MySQL and BigQuery. In other databases it can be an operator or start a name.
import { WORDS } from "./sql-clauses.js";

// After these, a # is neither an operator nor the start of a name.
const BEFORE_COMMAND = /^(?:[;}]|begin|then|else|do|loop)$/i;
// After these, it is not an operator.
const BEFORE_VALUE = /^[,(]$/;
// After these, there can be a table of SQL Server that starts with #, and then its other name.
const BEFORE_TABLE = /^(?:exec|execute|merge|proc|procedure|top|[,()])$/i;

// After a value, two words can only be a comment if the second one is not of SQL: price # the total
const TWO_WORDS = /^#[ \t]*[\p{L}\p{N}']+[ \t]+([\p{L}\p{N}']+)/u;
// With one word it can be a comment of MySQL or an operator of PostgreSQL: a # b
const ONE_WORD = /^#[ \t]+[\p{L}\p{N}_.]+[ \t]*(?:\r?\n|$)/u;

const isFirst = (code) => !code || code.kind === "end" || BEFORE_COMMAND.test(code.value);

const isBeforeTable = ({ kind, low, value }) => kind === "operator" || WORDS.has(low) || BEFORE_TABLE.test(value);

function hasTwoWords(text) {
  const [, second] = TWO_WORDS.exec(text) ?? [];
  return second && !WORDS.has(second.toLowerCase());
}

// `text` starts with a #. `code` is the piece before it that is not a comment, and `line` says if a line starts there.
export function startsComment(text, { line, code }) {
  if (isFirst(code)) return true;
  // With #name there can be a table of SQL Server, and data#>x and data#-x have an operator.
  if (/^#[\p{L}\p{N}_]/u.test(text)) return !isBeforeTable(code) && (line || hasTwoWords(text));
  if (/^#[>-]/.test(text)) return false;
  return line || BEFORE_VALUE.test(code.value) || ONE_WORD.test(text) || hasTwoWords(text);
}

// Whether what was read as a comment can also be an operator.
export const canBeOperator = (text, { line, code }) =>
  !line && ONE_WORD.test(text) && !isFirst(code) && !BEFORE_VALUE.test(code.value);
