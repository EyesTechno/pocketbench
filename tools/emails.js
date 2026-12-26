import { amount, distinct, howMany, LANGUAGE, languageOf, pick } from "./random.js";
import { DOMAINS, person, username } from "./people-data.js";

export default {
  name: { en: "Test emails and usernames", es: "Correos y usuarios de prueba" },
  about: {
    en: "Email addresses at domains reserved for examples, so that nobody gets your tests. All different",
    es: "Direcciones en dominios reservados para ejemplos, para que nadie reciba tus pruebas. Todas distintas",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "domain",
      type: "select",
      label: { en: "Domain", es: "Dominio" },
      options: {
        any: { en: "A mix of the three", es: "Mezcla de los tres" },
        ...Object.fromEntries(DOMAINS.map((d) => [d, { en: d, es: d }])),
        "mail.test": {
          en: "mail.test: only exists if you create it in your network",
          es: "mail.test: solo existe si lo creas en tu red",
        },
        none: { en: "None: only the username", es: "Ninguno: solo el usuario" },
      },
    },
    { ...LANGUAGE, label: { en: "Language of the names", es: "Idioma de los nombres" } },
    howMany(1000),
  ],

  run: ({ domain, language, count }, lang) =>
    distinct(amount(count, 1000), (again) => {
      const name = username(person(languageOf(language, lang)), again);
      return domain === "none" ? name : `${name}@${domain === "any" ? pick(DOMAINS) : domain}`;
    }).join("\n"),
};
