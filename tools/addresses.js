import { amount, howMany, LANGUAGE, languageOf, toCsv, toJson } from "./random.js";
import { address, RECORDS } from "./people-data.js";

function write({ address: street, city, region, postcode }, country) {
  if (country === "en") return `${street}, ${city}, ${region} ${postcode}`;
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
      ...LANGUAGE,
      label: { en: "Country", es: "País" },
      options: {
        auto: { en: "United States, for this language", es: "España, por el idioma" },
        en: { en: "United States", es: "Estados Unidos" },
        es: { en: "Spain", es: "España" },
      },
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: { line: { en: "One line each", es: "Una línea cada una" }, ...RECORDS },
    },
    howMany(1000),
  ],

  run({ language, format, count }, lang) {
    const country = languageOf(language, lang);
    const rows = Array.from({ length: amount(count, 1000) }, () => address(country));
    if (format === "json") return toJson(rows);
    if (format === "csv") return toCsv(rows);
    return rows.map((row) => write(row, country)).join("\n");
  },
};
