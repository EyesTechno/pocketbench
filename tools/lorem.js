import { fail } from "./fail.js";

const WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
const START = WORDS.slice(0, 8);
const LIMITS = { paragraphs: 200, sentences: 1000, words: 20000 };
const pick = (n) => Math.floor(Math.random() * n);

function words(count, start) {
  const out = start ? START.slice(0, count) : [];
  // No word twice in a row.
  while (out.length < count) { const w = WORDS[pick(WORDS.length)]; if (w !== out.at(-1)) out.push(w); }
  return out;
}
function sentence(start) {
  const list = words(start ? 8 : 6 + pick(10), start);
  if (start) list[4] += ","; else if (list.length > 9) list[3 + pick(4)] += ",";
  const text = list.join(" ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
const sentences = (count, start) => Array.from({ length: count }, (_, i) => sentence(start && !i)).join(" ");

export default {
  name: { en: "Lorem ipsum", es: "Lorem ipsum" },
  about: { en: "Filler text for a design, by paragraphs, sentences or words", es: "Texto de relleno para un diseño, por párrafos, frases o palabras" },
  category: "generate",
  again: true,
  fields: [
    { id: "count", type: "number", label: { en: "How many", es: "Cuántos" }, value: "3", min: 1, max: 20000, step: 1 },
    { id: "unit", type: "select", label: { en: "Of", es: "De" }, options: { paragraphs: { en: "Paragraphs", es: "Párrafos" }, sentences: { en: "Sentences", es: "Frases" }, words: { en: "Words", es: "Palabras" } } },
    { id: "start", type: "checkbox", label: { en: 'Start with "Lorem ipsum"', es: "Empezar por «Lorem ipsum»" }, value: true },
    { id: "html", type: "checkbox", label: { en: "With HTML paragraphs", es: "Con párrafos en HTML" } },
  ],
  run({ count, unit, start, html }) {
    const n = Number(count), max = LIMITS[unit];
    if (!(Number.isInteger(n) && n >= 1 && n <= max)) throw fail(`Type a whole number from 1 to ${max}.`, `Escribe un número entero del 1 al ${max}.`);
    const blocks = unit === "paragraphs" ? Array.from({ length: n }, (_, i) => sentences(4 + pick(4), start && !i)) : [unit === "words" ? words(n, start).join(" ") : sentences(n, start)];
    return html ? blocks.map((b) => `<p>${b}</p>`).join("\n") : blocks.join("\n\n");
  },
};
