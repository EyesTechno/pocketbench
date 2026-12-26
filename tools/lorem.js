import { fail } from "./fail.js";

const WORDS = (
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et " +
  "dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea " +
  "commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur " +
  "excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum"
).split(" ");

const START = WORDS.slice(0, 8);
const LIMITS = { paragraphs: 200, sentences: 1000, words: 20000 };
const below = (limit) => Math.floor(Math.random() * limit);

function words(count, start) {
  const chosen = start ? START.slice(0, count) : [];
  // No word twice in a row.
  while (chosen.length < count) {
    const word = WORDS[below(WORDS.length)];
    if (word !== chosen.at(-1)) chosen.push(word);
  }
  return chosen;
}

function sentence(start) {
  const list = words(start ? 8 : 6 + below(10), start);
  if (start) list[4] += ",";
  else if (list.length > 9) list[3 + below(4)] += ",";
  const text = list.join(" ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

const sentences = (count, start) => Array.from({ length: count }, (_, i) => sentence(start && !i)).join(" ");

export default {
  name: { en: "Lorem ipsum", es: "Lorem ipsum" },
  about: {
    en: "Filler text for a design, by paragraphs, sentences or words",
    es: "Texto de relleno para un diseño, por párrafos, frases o palabras",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "count",
      type: "number",
      label: { en: "How many", es: "Cuántos" },
      value: "3",
      min: 1,
      max: 20000,
      step: 1,
    },
    {
      id: "unit",
      type: "select",
      label: { en: "Of", es: "De" },
      options: {
        paragraphs: { en: "Paragraphs", es: "Párrafos" },
        sentences: { en: "Sentences", es: "Frases" },
        words: { en: "Words", es: "Palabras" },
      },
    },
    {
      id: "start",
      type: "checkbox",
      label: { en: 'Start with "Lorem ipsum"', es: "Empezar por «Lorem ipsum»" },
      value: true,
    },
    {
      id: "html",
      type: "checkbox",
      label: { en: "With HTML paragraphs", es: "Con párrafos en HTML" },
    },
  ],

  run({ count, unit, start, html }) {
    const total = Number(count);
    const max = LIMITS[unit];
    if (!(Number.isInteger(total) && total >= 1 && total <= max)) {
      throw fail(`Type a whole number from 1 to ${max}.`, `Escribe un número entero del 1 al ${max}.`);
    }
    let blocks;
    if (unit === "words") blocks = [words(total, start).join(" ")];
    else if (unit === "sentences") blocks = [sentences(total, start)];
    else blocks = Array.from({ length: total }, (_, i) => sentences(4 + below(4), start && !i));
    return html ? blocks.map((block) => `<p>${block}</p>`).join("\n") : blocks.join("\n\n");
  },
};
