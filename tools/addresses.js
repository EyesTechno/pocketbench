import { amount, howMany, toCsv, toJson } from "./random.js";
import { address, RECORDS } from "./people-data.js";

// The language of the streets and towns of each country.
const LANGUAGES = { US: "en", ES: "es" };

function write({ address: street, city, region, postcode }, country) {
  if (country === "US") return `${street}, ${city}, ${region} ${postcode}`;
  // A city can have the same name as its province.
  return region === city ? `${street}, ${postcode} ${city}` : `${street}, ${postcode} ${city} (${region})`;
}

export default {
  name: { en: "Test addresses", es: "Direcciones de prueba" },
  about: {
    en: "Postal addresses in real cities of the United States or Spain, in streets that do not exist",
    es: "Direcciones postales en ciudades reales de España o Estados Unidos, en calles que no existen",
  },
  category: "generate",
  again: true,
  file: ({ format }) => (format === "line" ? undefined : `addresses.${format}`),
  fields: [
    {
      id: "country",
      type: "country",
      label: { en: "Country", es: "País" },
      countries: Object.keys(LANGUAGES),
      value: "US",
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: { line: { en: "One line each", es: "Una línea cada una" }, ...RECORDS },
    },
    howMany(1000),
  ],

  run({ country, format, count }) {
    const rows = Array.from({ length: amount(count, 1000) }, () => address(LANGUAGES[country]));
    if (format === "json") return toJson(rows);
    if (format === "csv") return toCsv(rows);
    return rows.map((row) => write(row, country)).join("\n");
  },
};
