// Cuts SQL into its pieces without changing them. It does not follow the rules of one database, so it also reads what
// others add.
import { Ends } from "./sql-ends.js";

// Longer ones first, because the first that matches wins.
const OPERATORS = [
  /->>|#>>|->|#>|#-|<=>|\|\|\//, // Values inside JSON, and a few of PostgreSQL.
  /~~~|!~~\*?|!~\*?|~~\*?/, // LIKE and regular expressions, as signs.
  /\.\./, // From 1 to 10 is 1..10, and in SQL Server db..name leaves out the owner.
  /<->|<<=|>>=|::|:=|=>|<=|>=|<>|!=|==|\|\||&&|@>|<@|\?\||\?&|\?-|@@|~\*|<<|>>/,
  /\|>|\*\*|\?\?|@\?|!!|[-+*/%&|^]=|!<|!>/, // The pipe of BigQuery, powers, a += 1 and more of SQL Server.
  /[-+*/%=<>!~^&|#@?]/,
];

// Anybody can make operators in PostgreSQL, such as &<| or @#@. Only one with a rare sign can end in + or -.
const SIGNS = /^(?:(?!--|\/\*)[-+*/%=<>!~^&|#@?])+/;
const RARE_SIGN = /[~!@#%^&|?]/;
// After an operator, these are of its value, as in a=-1, a=?, a=@name, a=#name and a=%s.
const STARTS_VALUE = /^[-+~!]*(?:\?|(?:@@?|#)(?=[\p{L}_{])|%(?=s\b|\(\w))?(?![-+*/%=<>!~^&|#@?])/u;

// What a program fills in later.
const PLACES = [
  /\{\{[^]{0,500}?\}\}/, // {{ name }}
  /\{%[^]{0,500}?%\}/, // {% if name %}
  /[$#]\{[^}]{0,500}\}/, // ${name}
  /%\(\w+\)s|%s\b/, // %(name)s
  /@@?#?[\p{L}_][\p{L}\p{N}_$#]*/u, // @name
  /:[\p{L}_][\p{L}\p{N}_]*/u, // :name
  /\$\d+/, // $1
  /\?(?![|&?#]|-[|\s])/, // ?
];

const oneOf = (patterns, flags) => new RegExp(`^(?:${patterns.map(({ source }) => source).join("|")})`, flags);

const COMMENT = /^--[^\n]*/;
// MySQL and BigQuery also take # for a comment. In others it can be an operator or the start of a name.
const COMMENT_OF_LINE = /^(?:--|#(?![>\w-]))[^\n]*/;
const COMMENT_OF_COMMAND = /^(?:--|#)[^\n]*/;
// After these, a # is not an operator. After the first ones, it does not start a name either.
const BEFORE_COMMAND = /^(?:[;}]|begin|then|else|do|loop)$/i;
const BEFORE_VALUE = /^[,(]$/;
const IN_BRACKETS = /^\[[^\][\n]+\]/;

// A text can have letters before, as in N'ñ' or x'ff'.
export const STANDARD_QUOTES = [
  ["text", /^(?:[nbxr]|rb|br|u&)?'(?:[^']|'')*'/i],
  ["name", /^(?:u&)?"(?:[^"]|"")*"/i],
];

// \' does not end a text, and "a" can be another one.
const WITH_SLASHES = /^(?:[nbxr]|rb|br|u&)?'(?:[^'\\]|\\[^]|'')*'/i;
export const MYSQL_QUOTES = [
  ["text", WITH_SLASHES],
  ["name", /^"(?:[^"\\]|\\[^]|"")*"/],
];

// It also has r"\d", and """ for a text of several lines.
export const BIGQUERY_QUOTES = [
  ["text", /^(?:r|b|rb|br)?("""|''')(?:[^\\]|\\[^])*?\1/i],
  ["text", WITH_SLASHES],
  ["name", /^(?:r|b|rb|br)?"(?:[^"\\]|\\[^]|"")*"/i],
];

// 1..10 are two numbers and an operator. 256K and 12c are not numbers but words.
const NUMBER = /^(?:0x[\da-f]+|(?:\d[\d_]*(?:\.(?!\.)[\d_]*)?|\.\d[\d_]*)(?:e[-+]?\d+)?)(?![\p{L}\p{N}_$])/iu;

const KNOWN_OPERATOR = oneOf(OPERATORS);

// The operator that starts a text, also one that is not in the list.
function readOperator(text) {
  const [known] = KNOWN_OPERATOR.exec(text) ?? [];
  if (!known) return null;
  const [signs] = SIGNS.exec(text) ?? [known];
  const isKnown = signs.length <= known.length || STARTS_VALUE.test(text.slice(known.length));
  if (isKnown) return [known];
  return [RARE_SIGN.test(signs) ? signs : signs.replace(/[-+]+$/, "")];
}

const COMMENT_BLOCK = /^\/\*[^]*?\*\//;
const MOST_NESTED = 20;

// Where a comment ends when it can have others inside, as in PostgreSQL and SQL Server. 0 if one of them has no end.
function endOfNested(text) {
  let depth = 0;
  for (const { 0: edge, index } of text.matchAll(/\/\*|\*\//g)) {
    depth += edge === "/*" ? 1 : -1;
    if (depth === 0) return index + edge.length;
    if (depth > MOST_NESTED) return 0;
  }
  return 0;
}

// In other databases the first end closes the comment, and what is inside does not matter.
function readBlock(text) {
  const [block] = COMMENT_BLOCK.exec(text) ?? [];
  if (!block) return null;
  const end = block.includes("/*", 2) ? endOfNested(text) : 0;
  return [end ? text.slice(0, end) : block];
}

// The other way of Oracle to write a text, with a quote of any kind: q'[it's]', q'{it's}', q'!it's!'.
const TEXT_OF_ORACLE = /^n?q'(?:\[[^]*?\]|\{[^]*?\}|\([^]*?\)|<[^]*?>|([^\s[{(<])[^]*?\1)'/i;

const KINDS = [
  ["text", TEXT_OF_ORACLE],
  ["text", /^e'(?:[^'\\]|\\[^]|'')*'/i],
  ["text", /^(\$(?:[a-z_]\w*)?\$)[^]*?\1/i],
  ["name", /^`(?:[^`]|``)*`/],
  ["name", oneOf(PLACES, "u")],
  ["number", NUMBER],
  ["word", /^#{0,2}[\p{L}\p{N}_][\p{L}\p{N}_$#]*/u],
  ["operator", { exec: readOperator }],
  ["mark", /^[^]/u],
];

function commentPattern(line, code) {
  if (!code || code.kind === "end" || BEFORE_COMMAND.test(code.value)) return COMMENT_OF_COMMAND;
  return line || BEFORE_VALUE.test(code.value) ? COMMENT_OF_LINE : COMMENT;
}

// Returns [kind, value]. `before` is the piece before it, and `code` the last one that is not a comment.
function readPiece(rest, { before, code, space, line, quotes }) {
  // In SQL Server [a b] is a name. In others it is a place in a list, as in a[1], f(x)[1] or a[1][2].
  const isPlace = !space && /[\p{L}\p{N}_$"`\])]$/u.test(before?.value ?? "");
  const kinds = [
    ["comment", commentPattern(line, code)],
    ...(isPlace ? [] : [["name", IN_BRACKETS]]),
    ["block", { exec: readBlock }],
    ...quotes,
    ...KINDS,
  ];
  for (const [kind, pattern] of kinds) {
    const [value] = pattern.exec(rest) || [];
    if (value !== undefined) return [kind, value];
  }
}

// Whether a quote, a comment or a $$ starts here and never ends.
function hasNoEnd(kind, value, rest) {
  if (kind === "mark" && /^['"`]/.test(value)) return true;
  if (kind === "operator" && rest.startsWith("/*")) return true;
  return kind !== "text" && /^\$([a-z_]\w*)?\$/i.test(rest);
}

// Each piece has { kind, value, low, space, line }: its text, the word in small letters, and whether a space or a new
// line came before. `quotes` says how the database writes texts. Returns null if something has no end.
export function split(sql, quotes = STANDARD_QUOTES) {
  const pieces = [];
  const spaces = /\s*/y;
  const ends = new Ends();
  let at = 0;
  let code;
  while (at < sql.length) {
    spaces.lastIndex = at;
    const [gap] = spaces.exec(sql);
    at += gap.length;
    if (at >= sql.length) break;
    const space = gap !== "";
    const line = !pieces.length || gap.includes("\n");
    const before = pieces.at(-1);
    const rest = sql.slice(at);
    // What follows a dot is a name, also when it is a word of SQL.
    const isAfterDot = before?.value === "." || before?.value === "..";
    const isVariable = before?.value === "<@" && !space;
    const end = ends.read(rest, line);
    const [kind, whole] = end ? ["end", end] : readPiece(rest, { before, code, space, line, quotes });
    if (!end && hasNoEnd(kind, whole, rest)) return null;
    const value = kind === "word" || kind === "operator" || kind === "mark" ? ends.cut(whole) : whole;
    pieces.push({
      kind,
      value: kind === "comment" ? value.trimEnd() : value,
      low: kind === "word" && !isAfterDot && !isVariable ? value.toLowerCase() : "",
      space,
      line,
    });
    if (kind !== "comment" && kind !== "block") code = pieces.at(-1);
    at += value.length;
  }
  return pieces;
}
