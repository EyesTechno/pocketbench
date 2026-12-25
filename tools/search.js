import keywords from "./keywords.js";

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Where a word appears: 0 is a whole word of the name, 4 is the middle of any word, and Infinity is nowhere.
function place(word, name, rest) {
  const words = name.split(/[^\p{L}\p{N}]+/u);
  if (words.includes(word)) return 0;
  if (words.some((w) => w.startsWith(word))) return 1;
  if (rest.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(word)) || ` ${rest}`.includes(` ${word}`)) return 2;
  if (name.includes(word)) return 3;
  // "ip" is also inside "script" and "description": short words have to start a word.
  return word.length > 3 && rest.includes(word) ? 4 : Infinity;
}

// The ids of the tools that have every word, in either language, the best matches first and, among equals, the names that start with the first word.
export function search(tools, text, lang) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return Object.entries(tools).map(([id, { name, about }]) => {
    const rest = plain(`${id} ${name.en} ${name.es} ${about.en} ${about.es} ${keywords[id] || ""}`);
    return { id, name: name[lang], score: Math.max(-1, ...words.map((w) => place(w, plain(name[lang]), rest))), at: words.length ? plain(name[lang]).indexOf(words[0]) : 0 };
  }).filter(({ score }) => score < Infinity).sort((a, b) => a.score - b.score || a.at - b.at || a.name.localeCompare(b.name, lang)).map(({ id }) => id);
}
