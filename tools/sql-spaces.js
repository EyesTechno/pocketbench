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

const isBetweenNumbers = (a, b) => a.value === ".." || b.value === ".." || (a.kind === "number" && b.kind === "number");

const isPartOfAccount = (a, b) =>
  a.value === "@" || (b.value.startsWith("@") && a.kind !== "operator" && a.value !== ",");

const isMaybeName = ({ value, space }) => /^#(?:>>?|-)$/.test(value) && !space;

const isSign = (a, earlier) => a.kind === "operator" && /^[-+~!]$/.test(a.value) && !endsValue(earlier);

const isUnknown = (a, b) => (a.kind === "mark" && !/^[)\]]$/.test(a.value)) || b.kind === "mark";

function hasSpaceBeforeGroup(a, b) {
  const isAfterWord = WORDS.has(a.low) && !FUNCTION_WORDS.test(a.low);
  return b.space || a.kind === "operator" || a.value === "," || isAfterWord;
}

const always = () => true;
const never = () => false;
const asItWas = (a, b) => b.space;

// Pairs of a question about two pieces, and whether there is a space between them. The first yes wins.
const RULES = [
  [(a, b) => /^[,;)\].]$/.test(b.value) || /^[([.]$/.test(a.value), never],
  // In PostgreSQL data#>x looks for x inside data, and in Oracle the name data# is greater than x.
  [(a, b) => isMaybeName(a) || isMaybeName(b), asItWas],
  // In Snowflake and Databricks data:name is a value inside data.
  [(a, b) => b.kind === "name" && /^:./.test(b.value) && endsValue(a), asItWas],
  // Neither 1..10 nor 127.0.0.1, which is 127.0 and .0 and .1, need spaces.
  [isBetweenNumbers, asItWas],
  [(a, b) => a.value === "::" || b.value === "::", never],
  // MySQL does not take spaces in 'ada'@'localhost', nor in ada@localhost.
  [isPartOfAccount, asItWas],
  // <@name is the operator <@ in PostgreSQL, but < and @name in SQL Server.
  [(a, b) => a.kind === "operator" && /.@$/.test(a.value) && !b.space, never],
  [(a, b) => b.value === "(", hasSpaceBeforeGroup],
  [(a, b) => b.value === "[", asItWas],
  // In SQL Server [a[]]b] is the name a[]b.
  [(a, b) => a.value === "]" && (b.kind === "word" || b.kind === "number"), asItWas],
  // ARRAY<INT64>[1, 2] is a list with its type.
  [(a, b) => /^>+$/.test(a.value) && b.value.startsWith("["), asItWas],
  [(a) => a.value === ",", always],
  // The minus of -1 goes with its number, but not with another minus: two of them start a comment.
  [(a, b, earlier) => isSign(a, earlier), (a, b) => b.kind === "operator"],
  // Without a rule, what was together stays together.
  [isUnknown, asItWas],
  [always, always],
];

function spaceByRule(earlier, a, b) {
  const [, hasSpace] = RULES.find(([isAbout]) => isAbout(a, b, earlier));
  return hasSpace(a, b);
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
