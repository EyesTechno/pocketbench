// Cuts SQL into its pieces without changing them. It does not follow the rules of one database, so it also reads what others add.
const OPERATORS = /^(?:->>|#>>|->|#>|<=>|\|\|\/|!~~\*?|!~\*?|~~\*?|<->|<<=|>>=|::|:=|=>|<=|>=|<>|!=|==|\|\||&&|@>|<@|\?\||\?&|@@|~\*|<<|>>|[-+*/%=<>!~^&|#@?])/;

// Each piece has { kind, value, low, space, line }: its text, the word in small letters, and whether a space or a new line came before.
// `slashes` says if \' is a quote inside a text, as in MySQL. Returns null if something has no end.
export function split(sql, slashes) {
  const tokens = [], quoted = slashes ? "'(?:[^'\\\\]|\\\\[^]|'')*'" : "'(?:[^']|'')*'";
  const KINDS = [
    ["block", /^\/\*[^]*?\*\//],
    ["text", new RegExp(`^(?:[nbxr]|u&)?${quoted}`, "i")],
    ["text", /^e'(?:[^'\\]|\\[^]|'')*'/i],
    ["text", /^(\$(?:[a-z_]\w*)?\$)[^]*?\1/i],
    ["name", /^(?:"(?:[^"]|"")*"|`(?:[^`]|``)*`)/],
    // What a program fills in later.
    ["name", /^(?:\{\{[^]{0,500}?\}\}|\{%[^]{0,500}?%\}|[$#]\{[^}]{0,500}\}|%\(\w+\)s|%s\b|@@?[\p{L}_][\p{L}\p{N}_$]*|:[\p{L}_][\p{L}\p{N}_]*|\$\d+|\?(?![|&?]))/u],
    ["number", /^(?:0x[\da-f]+|(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)(?![\p{L}_])/iu],
    ["word", /^[\p{L}\p{N}_#][\p{L}\p{N}_$#]*/u],
    ["operator", OPERATORS],
    ["mark", /^[^]/u],
  ];
  for (let at = 0, space = false, line = true; at < sql.length;) {
    const white = /\s*/y; white.lastIndex = at;
    const [gap] = white.exec(sql);
    if (gap) { at += gap.length; space = true; line ||= gap.includes("\n"); if (at >= sql.length) break; }
    const rest = sql.slice(at), before = tokens.at(-1);
    let kind, value;
    const take = (name, pattern) => { if (value === undefined) { value = pattern.exec(rest)?.[0]; kind = name; } };
    take("comment", line ? /^(?:--|#(?![>\w-]))[^\n]*/ : /^--[^\n]*/);
    // In SQL Server [a b] is a name. In others it is a place in a list, as in a[1].
    if (space || !before || /^[.,(]$/.test(before.value)) take("name", /^\[[^\][\n]+\]/);
    for (const [name, pattern] of KINDS) take(name, pattern);
    if (kind === "mark" && /^['"`]/.test(value) || (kind === "operator" && rest.startsWith("/*")) || (kind !== "text" && /^\$([a-z_]\w*)?\$/i.test(rest))) return null;
    tokens.push({ kind, value: kind === "comment" ? value.trimEnd() : value, low: kind === "word" && before?.value !== "." ? value.toLowerCase() : "", space, line });
    at += value.length; space = line = false;
  }
  return tokens;
}
