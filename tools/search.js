import keywords from "./keywords.js";
import often from "./often.js";
import { EMPTY, isOptional, sameAction } from "./search-words.js";

// Small letters without accents.
const simplify = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const wordsOf = (text) => text.split(/[^\p{L}\p{N}]+/u);

const NOWHERE = Infinity;
const OTHER_WORD = 3;

// Where a word appears: 0 is a whole word of the name, 4 is the middle of any word.
function placeOfWord(wanted, { title, titleWords, rest, restWords }) {
  const startsWithIt = (word) => word.startsWith(wanted);
  if (titleWords.includes(wanted)) return 0;
  if (titleWords.some(startsWithIt)) return 1;
  if (restWords.some(startsWithIt) || ` ${rest}`.includes(` ${wanted}`)) return 2;
  if (title.includes(wanted)) return 3;
  // "ip" is also inside "script" and "description": short words have to start a word.
  return wanted.length > 3 && rest.includes(wanted) ? 4 : NOWHERE;
}

// "passwords" and "colores" also find "password" and "color".
function singular(word) {
  const cut = word.replace(/(?<=[^aeiou])es$|s$/, "");
  return cut.length > 2 ? cut : word;
}

function place(wanted, tool) {
  const own = Math.min(placeOfWord(wanted, tool), placeOfWord(singular(wanted), tool));
  if (own < 2) return own;
  const others = sameAction(wanted);
  if (others.some((other) => tool.titleWords.includes(other))) return 2;
  return others.some((other) => tool.restWords.includes(other)) ? Math.min(own, OTHER_WORD) : own;
}

function searchable([id, { name, about }], lang) {
  const title = simplify(name[lang]);
  const rest = simplify(`${id} ${name.en} ${name.es} ${about.en} ${about.es} ${keywords[id] || ""}`);
  const restWords = wordsOf(rest);
  return { id, name: name[lang], title, titleWords: wordsOf(title), rest, restWords };
}

// Commas, quotes and question marks around a word are not part of it.
function wordsToFind(text) {
  const words = simplify(text)
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}.]+|[^\p{L}\p{N}+#]+$/gu, ""))
    .filter(Boolean);
  const useful = words.filter((word) => !EMPTY.has(word));
  return useful.length ? useful : words;
}

const NOT_SAID = 5;
const everyday = (id) => (often.includes(id) ? 0 : 1);

// The words that a tool has to have. If all are optional, all of them.
function subjectsOf(words) {
  const subjects = words.filter((word) => !isOptional(word));
  return subjects.length ? subjects : words;
}

const positionIn = (title, word) => {
  const at = title.indexOf(word);
  return at < 0 ? NOWHERE : at;
};

// How well each tool fits the words, and how many of its subjects it does not have.
function rateAll(tools, words, lang) {
  const subjects = subjectsOf(words);
  return Object.entries(tools).map((entry) => {
    const tool = searchable(entry, lang);
    const placeOf = new Map(words.map((word) => [word, place(word, tool)]));
    return {
      ...tool,
      score: words.reduce((sum, word) => sum + Math.min(placeOf.get(word), NOT_SAID), 0),
      at: subjects.length ? positionIn(tool.title, subjects[0]) : 0,
      missing: subjects.filter((word) => placeOf.get(word) === NOWHERE).length,
      isRelated: subjects.some((word) => placeOf.get(word) <= OTHER_WORD),
    };
  });
}

// The best matches first. Among equals, with one subject, the tools for every day. With two, their order says what to
// turn into what, so the names that start with the first one.
function sortedIds(found, words, lang) {
  const byUse = (a, b) => everyday(a.id) - everyday(b.id);
  const byStart = (a, b) => a.at - b.at;
  const [first, second] = subjectsOf(words).length === 1 ? [byUse, byStart] : [byStart, byUse];
  const compare = (a, b) => a.score - b.score || first(a, b) || second(a, b) || a.name.localeCompare(b.name, lang);
  return found.sort(compare).map(({ id }) => id);
}

// The ids of the tools that have every word that matters, in either language.
export function search(tools, text, lang) {
  const words = wordsToFind(text);
  const found = rateAll(tools, words, lang).filter(({ missing }) => !missing);
  return sortedIds(found, words, lang);
}

// For when no tool has them all: the ones that have the most.
export function searchClosest(tools, text, lang) {
  const words = wordsToFind(text);
  const related = rateAll(tools, words, lang).filter(({ isRelated }) => isRelated);
  const fewest = Math.min(...related.map(({ missing }) => missing));
  const closest = related.filter(({ missing }) => missing === fewest);
  return sortedIds(closest, words, lang);
}
