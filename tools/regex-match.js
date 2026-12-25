const LIMIT = 500;
const quote = (text) => (text === undefined ? "undefined" : JSON.stringify(text));

// Runs one regular expression. The page calls it in a worker, so that a slow one can be stopped.
export function matchRegex({ pattern, flags, text, mode, replacement }) {
  const regex = new RegExp(pattern, flags), rows = [];
  let count = 0;
  for (const match of regex.global ? text.matchAll(regex) : [regex.exec(text)].filter(Boolean)) {
    if (++count > LIMIT) continue;
    const names = Object.entries(match.groups || {}).map(([name, value]) => `   ${name}: ${quote(value)}`);
    rows.push([`${match.index}-${match.index + match[0].length}  ${quote(match[0])}`, ...match.slice(1).map((value, i) => `   $${i + 1}: ${quote(value)}`), ...names].join("\n"));
  }
  if (count > LIMIT) rows.push(`… +${count - LIMIT}`);
  return { count, list: rows.join("\n"), replaced: mode === "replace" ? text.replace(regex, replacement) : undefined };
}
