import keywords from "./keywords.js";

// Small letters without accents.
const simplify = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const wordsOf = (text) => text.split(/[^\p{L}\p{N}]+/u);

// Where a word appears: 0 is a whole word of the name, 4 is the middle of any word, and Infinity is nowhere.
function place(wanted, name, rest) {
  const startsWithIt = (word) => word.startsWith(wanted);
  const words = wordsOf(name);
  if (words.includes(wanted)) return 0;
  if (words.some(startsWithIt)) return 1;
  if (wordsOf(rest).some(startsWithIt) || ` ${rest}`.includes(` ${wanted}`)) return 2;
  if (name.includes(wanted)) return 3;
  // "ip" is also inside "script" and "description": short words have to start a word.
  return wanted.length > 3 && rest.includes(wanted) ? 4 : Infinity;
}

// The ids of the tools that have every word, in either language, the best matches first and, among equals, the names
// that start with the first word.
export function search(tools, text, lang) {
  const words = simplify(text).split(/\s+/).filter(Boolean);
  const rate = ([id, { name, about }]) => {
    const title = simplify(name[lang]);
    const rest = simplify(`${id} ${name.en} ${name.es} ${about.en} ${about.es} ${keywords[id] || ""}`);
    return {
      id,
      name: name[lang],
      score: Math.max(-1, ...words.map((word) => place(word, title, rest))),
      at: words.length ? title.indexOf(words[0]) : 0,
    };
  };
  return Object.entries(tools)
    .map(rate)
    .filter(({ score }) => score < Infinity)
    .sort((a, b) => a.score - b.score || a.at - b.at || a.name.localeCompare(b.name, lang))
    .map(({ id }) => id);
}
