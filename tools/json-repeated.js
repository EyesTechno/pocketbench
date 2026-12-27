const MOST_NOTES = 20;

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

// Turns the place of each key, from first to last, into its line.
export function toLines(text, found) {
  let line = 1;
  let counted = 0;
  return found.map(({ key, at }) => {
    line += text.slice(counted, at).split("\n").length - 1;
    counted = at;
    return { key, line };
  });
}

// The keys that an object has more than once, in a valid JSON. Returns [{ key, line }], with the line where each one
// comes back.
export function findRepeated(text) {
  const next = /["{}]/g;
  const colon = /\s*:/y;
  const repeated = [];
  const open = [];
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
    if (keys.has(key)) repeated.push({ key, at });
    keys.add(key);
  }
  return toLines(text, repeated);
}

// JSON lets an object have the same key twice, but almost every program keeps only the last value. Returns the parts to
// add to a result: none if no key is repeated.
export function noteRepeated(repeated, lang = "en") {
  if (!repeated.length) return [];
  const write = {
    en: ({ key, line }) => `Line ${line}: "${key}" is repeated, and only its last value is here.`,
    es: ({ key, line }) => `Línea ${line}: "${key}" está repetida, y aquí solo queda su último valor.`,
  }[lang];
  const others = repeated.length - MOST_NOTES;
  const rest = { en: `And ${others} more.`, es: `Y ${others} más.` }[lang];
  const lines = [...repeated.slice(0, MOST_NOTES).map(write), ...(others > 0 ? [rest] : [])];
  return [{ label: { en: "Keep in mind", es: "Ten en cuenta" }, value: lines.join("\n") }];
}

// For the tools that read a JSON and give one text.
export function withRepeated(result, text, lang) {
  const notes = noteRepeated(findRepeated(text), lang);
  return notes.length ? [result, ...notes] : result.value;
}
