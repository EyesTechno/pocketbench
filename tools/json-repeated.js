// The place of the quote that closes a text. One with an odd number of backslashes before it is part of the text.
function closingQuote(text, opening) {
  let end = opening;
  let start;
  do {
    end = text.indexOf('"', end + 1);
    start = end;
    while (text[start - 1] === "\\") start--;
  } while ((end - start) % 2);
  return end;
}

// The keys that an object has more than once, in a valid JSON. Returns [{ key, line }], with the line where each one
// comes back.
export function findRepeated(text) {
  const next = /["{}]/g;
  const colon = /\s*:/y;
  const repeated = [];
  const open = [];
  let line = 1;
  let counted = 0;
  for (let found = next.exec(text); found; found = next.exec(text)) {
    const at = found.index;
    if (text[at] === "{") open.push(new Set());
    else if (text[at] === "}") open.pop();
    if (text[at] !== '"') continue;
    const end = closingQuote(text, at) + 1;
    next.lastIndex = end;
    colon.lastIndex = end;
    if (!colon.test(text)) continue;
    const key = JSON.parse(text.slice(at, end));
    const keys = open.at(-1);
    if (keys.has(key)) {
      line += text.slice(counted, at).split("\n").length - 1;
      counted = at;
      repeated.push({ key, line });
    }
    keys.add(key);
  }
  return repeated;
}
