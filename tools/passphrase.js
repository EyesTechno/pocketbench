import { amount, below, languageOf, LANGUAGE, pick, strength } from "./random.js";
import { fail } from "./fail.js";
import en from "./words-en.js";
import es from "./words-es.js";

const WORDS = { en, es };

const SEPARATORS = {
  "-": { en: "Hyphen", es: "Guion" },
  " ": { en: "Space", es: "Espacio" },
  ".": { en: "Dot", es: "Punto" },
  _: { en: "Underscore", es: "Guion bajo" },
};

export default {
  name: { en: "Passphrase generator", es: "Generar frases de contraseña" },
  about: {
    en: "Passwords made of random words, easy to remember and to type",
    es: "Contraseñas de palabras al azar, fáciles de recordar y de escribir",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "length",
      type: "number",
      label: { en: "Words", es: "Palabras" },
      value: "7",
      min: 3,
      max: 20,
      step: 1,
    },
    {
      id: "count",
      type: "number",
      label: { en: "How many", es: "Cuántas" },
      value: "1",
      min: 1,
      max: 100,
      step: 1,
    },
    LANGUAGE,
    {
      id: "separator",
      type: "select",
      label: { en: "Between words", es: "Entre palabras" },
      options: SEPARATORS,
    },
    {
      id: "capitals",
      type: "checkbox",
      label: { en: "Start each word with a capital", es: "Empezar cada palabra con mayúscula" },
    },
    {
      id: "number",
      type: "checkbox",
      label: { en: "Add a digit at the end", es: "Añadir un número al final" },
    },
  ],

  run({ length, count, language, separator, capitals, number }, lang) {
    const list = WORDS[languageOf(language, lang)];
    const total = Number(length);
    if (!Number.isInteger(total) || total < 3 || total > 20) {
      throw fail("Choose from 3 to 20 words.", "Elige entre 3 y 20 palabras.");
    }
    const one = () =>
      Array.from({ length: total }, () => pick(list))
        .map((w) => (capitals ? w[0].toUpperCase() + w.slice(1) : w))
        .join(separator) + (number ? below(10) : "");
    const many = amount(count, 100);
    return [
      {
        label: many === 1 ? { en: "Passphrase", es: "Frase" } : { en: "Passphrases", es: "Frases" },
        value: Array.from({ length: many }, one).join("\n"),
      },
      strength(Math.floor(total * Math.log2(list.length) + (number ? Math.log2(10) : 0)), lang),
    ];
  },
};
