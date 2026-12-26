import { makeAddress, writeAddress } from "./address-lines.js";
import { ADDRESS_COUNTRIES, loadCountry } from "./address-places.js";
import { RECORDS } from "./people-data.js";
import { amount, howMany, toCsv, toJson } from "./random.js";
import { WITH_LATIN } from "./vendor/geonames/index.js";

const MOST = 1000;

export default {
  name: { en: "Test addresses", es: "Direcciones de prueba" },
  about: {
    en: "Postal addresses in real towns of any country, written as people do there, in streets that do not exist",
    es: "Direcciones postales en ciudades reales de cualquier país, escritas como allí, en calles que no existen",
  },
  category: "generate",
  again: true,
  file: ({ format }) => (format === "line" ? undefined : `addresses.${format}`),
  fields: [
    {
      id: "country",
      type: "country",
      label: { en: "Country", es: "País" },
      countries: ADDRESS_COUNTRIES,
      value: "US",
    },
    {
      id: "script",
      type: "select",
      label: { en: "Letters", es: "Letras" },
      options: {
        local: { en: "Those of the country", es: "Las del país" },
        latin: { en: "Latin, for abroad", es: "Latinas, para el extranjero" },
      },
      when: ({ country }) => WITH_LATIN.includes(country),
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: { line: { en: "One line each", es: "Una línea cada una" }, ...RECORDS },
    },
    howMany(MOST),
  ],

  async run({ country, script, format, count }) {
    const total = amount(count, MOST);
    const place = await loadCountry(country);
    const isLatin = script === "latin" && WITH_LATIN.includes(country);
    const rows = Array.from({ length: total }, () => makeAddress(country, place, isLatin));
    if (format === "json") return toJson(rows);
    if (format === "csv") return toCsv(rows);
    const value = rows.map((row) => writeAddress(row, place, isLatin)).join("\n");
    return [{ label: { en: "Addresses", es: "Direcciones" }, value, dir: "auto" }];
  },
};
