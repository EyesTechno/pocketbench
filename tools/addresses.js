import { amount, howMany, LANGUAGE, languageOf, toCsv, toJson } from "./random.js";
import { address, RECORDS } from "./people-data.js";

export default {
  name: { en: "Test addresses", es: "Direcciones de prueba" },
  about: { en: "Postal addresses in real cities of the United States or Spain, in streets that do not exist", es: "Direcciones postales en ciudades reales de España o Estados Unidos, en calles que no existen" },
  category: "generate",
  again: true,
  file: ({ format }) => (format === "line" ? undefined : `addresses.${format}`),
  fields: [
    { ...LANGUAGE, label: { en: "Country", es: "País" }, options: { auto: { en: "United States, for this language", es: "España, por el idioma" }, en: { en: "United States", es: "Estados Unidos" }, es: { en: "Spain", es: "España" } } },
    { id: "format", type: "select", label: { en: "Format", es: "Formato" }, options: { line: { en: "One line each", es: "Una línea cada una" }, ...RECORDS } },
    howMany(1000),
  ],
  run({ language, format, count }, lang) {
    const country = languageOf(language, lang), rows = Array.from({ length: amount(count, 1000) }, () => address(country));
    if (format === "json") return toJson(rows);
    if (format === "csv") return toCsv(rows);
    return rows.map((r) => (country === "es" ? `${r.address}, ${r.postcode} ${r.city}${r.region === r.city ? "" : ` (${r.region})`}` : `${r.address}, ${r.city}, ${r.region} ${r.postcode}`)).join("\n");
  },
};
