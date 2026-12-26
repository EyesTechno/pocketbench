// The words of SQL, and which of them start a line of their own.

const list = (text) => text.trim().split(/\s+/);

// Words that nobody uses as the name of a table or a column without quotes. Only these change to capitals.
export const WORDS = new Set(
  list(`
    all alter and any as asc between by case cast check column constraint create cross current_date current_time
    current_timestamp default delete desc distinct drop else end except exists false fetch for foreign from full group
    having ilike in inner insert intersect into is join lateral left like limit natural not null offset on or order
    outer over partition primary recursive references returning right select set table then true union unique update
    using values view when where window with
  `),
);

const CLAUSES = [
  "select",
  "from",
  "where",
  "group by",
  "having",
  "order by",
  "limit",
  "offset",
  "fetch first",
  "fetch next",
  "window",
  "partition by",
  "qualify",
  "for update",
  "for share",
  "with",
  "with recursive",
  "union",
  "union all",
  "intersect",
  "intersect all",
  "except",
  "except all",
  "minus",
  "insert into",
  "values",
  "on conflict",
  "on duplicate key update",
  "returning",
  "update",
  "set",
  "delete from",
  "merge into",
  "when matched",
  "when not matched",
]
  .map((name) => name.split(" "))
  // The longest first, so that UNION ALL is not taken for UNION.
  .sort((a, b) => b.length - a.length);

const SIDES = "inner|cross|(?:left|right|full)(?: outer)?";
const JOIN = new RegExp(`^(?:natural )?(?:(?:${SIDES}) )?(?:join|straight_join)$|^(?:cross|outer) apply$`);
const LONGEST_JOIN = 4;

// Clauses with a list. When it has several things, each one goes on its own line.
const LISTS = new Set([
  "select",
  "from",
  "group by",
  "order by",
  "partition by",
  "window",
  "values",
  "set",
  "returning",
  "with",
  "with recursive",
  "on duplicate key update",
]);

// What makes a parenthesis a query of its own, and not a list or a condition.
const QUERY_STARTS = new Set(["select", "with", "insert", "update", "delete", "values", "partition", "order"]);

export const startsQuery = (token) => QUERY_STARTS.has(token?.low);
export const hasList = (clause) => LISTS.has(clause);
export const joinsQueries = (clause) => /^(union|intersect|except|minus)/.test(clause);

function joinAt(words) {
  for (let size = Math.min(LONGEST_JOIN, words.length); size > 0; size--) {
    if (JOIN.test(words.slice(0, size).join(" "))) return { name: "join", size };
  }
  return null;
}

// Some words start a clause in one place and mean another thing in others.
function isOtherThing(name, items, at) {
  const before = items[at - 1];
  const after = items[at + name.split(" ").length];
  switch (name) {
    case "from": // a IS DISTINCT FROM b
      return before?.low === "distinct" && /^(is|not)$/.test(items[at - 2]?.low);
    case "with": {
      // TIMESTAMP WITH TIME ZONE, and not WITH a AS (...) or WITH a (b) AS (...)
      const named = items[at + 2]?.low === "as";
      const namedWithColumns = after?.kind !== "mark" && items[at + 3]?.low === "as";
      return !named && !namedWithColumns;
    }
    case "limit":
    case "offset":
    case "window": // A column with that name
      return !after || !(after.open || after.low || after.kind === "number" || after.kind === "name");
    case "set": // ON DELETE SET NULL
      return /^(null|default|character)$/.test(before?.low);
    default:
      return false;
  }
}

// The clause or join that starts at a place, as { name, size }: `size` is how many words it has. Null if there is none.
// `inside` says that a clause came before in the same query: there, UPDATE belongs to another one.
export function clauseAt(items, at, inside) {
  const words = [];
  while (words.length < 5 && items[at + words.length]?.low) words.push(items[at + words.length].low);

  const join = joinAt(words);
  if (join) return join;

  const found = CLAUSES.find((clause) => clause.every((word, n) => words[n] === word));
  if (!found) return null;
  const name = found.join(" ");
  if ((name === "update" && inside) || isOtherThing(name, items, at)) return null;
  return { name, size: found.length };
}
