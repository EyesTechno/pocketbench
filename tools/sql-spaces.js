import { WORDS } from "./sql-clauses.js";
import { split } from "./sql-split.js";

export const isComment = (item) => item?.kind === "comment" || item?.kind === "block";

const VALUE_WORDS = /^(null|true|false|end|current_\w+)$/;
// Words that are also functions, as in LEFT(name, 3).
const FUNCTION_WORDS = /^(left|right|all|any|cast)$/;

function endsValue(token) {
  if (!token || token.kind === "operator" || /^[([,]$/.test(token.value)) return false;
  return !WORDS.has(token.low) || VALUE_WORDS.test(token.low);
}

// In PostgreSQL data#>x looks for x inside data, and in Oracle the name data# is greater than x.
const isMaybeName = ({ value, space }) => /^#(?:>>?|-)$/.test(value) && !space;

function spaceByRule(earlier, a, b) {
  if (/^[,;)\].]$/.test(b.value) || /^[([.]$/.test(a.value)) return false;
  if (isMaybeName(a) || isMaybeName(b)) return b.space;
  // In Snowflake and Databricks data:name is a value inside data.
  const isInside = /^:./.test(b.value) && b.kind === "name" && endsValue(a);
  if (isInside) return b.space;
  // Neither 1..10 nor 127.0.0.1, which is 127.0 and .0 and .1, need spaces.
  const isRange = a.value === ".." || b.value === "..";
  if (isRange || (a.kind === "number" && b.kind === "number")) return b.space;
  if (a.value === "::" || b.value === "::") return false;
  // MySQL does not take spaces in 'ada'@'localhost', nor in ada@localhost.
  const isAccount = b.value.startsWith("@") && a.kind !== "operator" && a.value !== ",";
  if (a.value === "@" || isAccount) return b.space;
  // <@name is the operator <@ in PostgreSQL, but < and @name in SQL Server.
  if (a.kind === "operator" && /.@$/.test(a.value) && !b.space) return false;
  if (b.value === "(") {
    const afterWord = WORDS.has(a.low) && !FUNCTION_WORDS.test(a.low);
    return b.space || a.kind === "operator" || a.value === "," || afterWord;
  }
  // In SQL Server [a[]]b] is the name a[]b.
  const isRestOfName = a.value === "]" && (b.kind === "word" || b.kind === "number");
  // ARRAY<INT64>[1, 2] is a list with its type.
  const isTypedList = /^>+$/.test(a.value) && b.value.startsWith("[");
  if (b.value === "[" || isRestOfName || isTypedList) return b.space;
  if (a.value === ",") return true;

  // The minus of -1 goes with its number, but not with another minus: two of them start a comment.
  const isSign = a.kind === "operator" && /^[-+~!]$/.test(a.value) && !endsValue(earlier);
  if (isSign) return b.kind === "operator";

  // Without a rule, what was together stays together.
  const isUnknown = (a.kind === "mark" && !/^[)\]]$/.test(a.value)) || b.kind === "mark";
  return isUnknown ? b.space : true;
}

function staysTheSameTogether(a, b) {
  const pieces = split(a.value + b.value);
  return pieces?.length === 2 && pieces[0].value === a.value && pieces[1].kind === b.kind;
}

// Whether there is a space between `a` and `b`. `earlier` is the piece before `a`.
export function needsSpace(earlier, a, b) {
  if (!a) return false;
  if (spaceByRule(earlier, a, b)) return true;
  // A space that was there stays if both would become another thing without it.
  return b.space && !isComment(a) && !isComment(b) && !staysTheSameTogether(a, b);
}
