import { amount, distinct, howMany, LANGUAGE, languageOf } from "./random.js";
import { person } from "./people-data.js";

const PARTS = {
  full: ({ first, last }) => `${first} ${last}`,
  first: ({ first }) => first,
  last: ({ last }) => last,
  order: ({ first, last }) => `${last}, ${first}`,
};

export default {
  name: { en: "Name generator", es: "Generar nombres" },
  about: {
    en: "Made-up names of people, with surnames, in English or Spanish",
    es: "Nombres de personas inventadas, con apellidos, en español o inglés",
  },
  category: "generate",
  again: true,
  fields: [
    LANGUAGE,
    {
      id: "part",
      type: "select",
      label: { en: "Write", es: "Escribir" },
      options: {
        full: { en: "First name and surname", es: "Nombre y apellidos" },
        order: { en: "Surname, first name", es: "Apellidos, nombre" },
        first: { en: "Only the first name", es: "Solo el nombre" },
        last: { en: "Only the surname", es: "Solo los apellidos" },
      },
    },
    howMany(1000),
  ],

  run({ language, part, count }, lang) {
    const total = amount(count, 1000);
    const create = () => PARTS[part](person(languageOf(language, lang)));
    // There are not so many first names or surnames, so those can repeat.
    return (part === "full" || part === "order" ? distinct(total, create) : Array.from({ length: total }, create)).join(
      "\n",
    );
  },
};
