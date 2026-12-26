import { amount, below, distinct, howMany, LANGUAGE, languageOf, pick, toCsv, toJson } from "./random.js";
import { address, DOMAINS, person, RECORDS, username } from "./people-data.js";
import { phone } from "./phones.js";
import { dni } from "./spanish-ids.js";

export default {
  name: { en: "Test people", es: "Personas de prueba" },
  about: {
    en:
      "Whole made-up people, with a name, email, date of birth and address that go together, only to test " +
      "software: a DNI can match a real one by chance",
    es:
      "Personas inventadas completas, con nombre, correo, fecha de nacimiento y dirección que encajan, solo " +
      "para probar programas: algún DNI puede coincidir por azar con uno real",
  },
  category: "generate",
  again: true,
  file: ({ format }) => `people.${format}`,
  fields: [
    LANGUAGE,
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: RECORDS,
    },
    howMany(1000),
  ],

  run({ language, format, count }, lang) {
    const id = languageOf(language, lang);
    const total = amount(count, 1000);
    const now = new Date();
    // From 18 to 80 years old.
    const newest = Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate());
    const days = Math.floor(62 * 365.25);
    const names = distinct(total, () => Object.values(person(id)).join("|")).map((name) => name.split("|"));
    const used = new Set();
    const numbers = distinct(total, id === "es" ? dni : () => phone("US", "e164"));
    const rows = names.map(([first, last], i) => {
      let user;
      for (let again = 0; !user || used.has(user); again++) user = username({ first, last }, again);
      used.add(user);
      return {
        first_name: first,
        last_name: last,
        username: user,
        email: `${user}@${pick(DOMAINS)}`,
        birth_date: new Date(newest - below(days) * 86400000).toISOString().slice(0, 10),
        // No phone in Spain is kept for fiction, so any could be of a real person, and the United States has nothing like the DNI with a check letter.
        ...(id === "es" ? { dni: numbers[i] } : { phone: numbers[i] }),
        ...address(id),
      };
    });
    return format === "csv" ? toCsv(rows) : toJson(rows);
  },
};
