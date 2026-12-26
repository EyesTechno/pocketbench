import { amount, below, distinct, howMany, pick } from "./random.js";
import { twoDigits } from "./texts.js";

const twoRandom = () => twoDigits(below(100));
const threeRandom = () => String(below(1000)).padStart(3, "0");

const US_AREAS = [
  ...["202", "206", "212", "213", "303", "305", "312", "404"],
  ...["415", "512", "602", "617", "702", "713", "718"],
];

// Only the numbers that each regulator keeps for fiction: nobody has them. Spain keeps none.
const COUNTRIES = {
  // 555-0100 to 555-0199: https://www.nanpa.com/numbering/555-line-numbers
  us: {
    name: { en: "United States", es: "Estados Unidos" },
    code: "+1",
    create: () => [pick(US_AREAS), "555", `01${twoRandom()}`],
    local: ([area, exchange, line]) => `(${area}) ${exchange}-${line}`,
  },
  // https://www.ofcom.org.uk/phones-and-broadband/phone-numbers/numbers-for-drama
  gb: {
    name: { en: "United Kingdom, mobile", es: "Reino Unido, móvil" },
    code: "+44",
    create: () => ["7700", `900${threeRandom()}`],
    local: (parts) => `0${parts.join(" ")}`,
  },
  london: {
    name: { en: "United Kingdom, London", es: "Reino Unido, Londres" },
    code: "+44",
    create: () => ["20", "7946", `0${threeRandom()}`],
    local: (parts) => `0${parts.join(" ")}`,
  },
  // 06 39 98 and 01 99 00, "numéros pour œuvres audiovisuelles": https://www.arcep.fr/uploads/tx_gsavis/25-2215.pdf
  fr: {
    name: { en: "France, mobile", es: "Francia, móvil" },
    code: "+33",
    create: () => ["6", "39", "98", twoRandom(), twoRandom()],
    local: (parts) => `0${parts.join(" ")}`,
  },
  paris: {
    name: { en: "France, Paris", es: "Francia, París" },
    code: "+33",
    create: () => ["1", "99", "00", twoRandom(), twoRandom()],
    local: (parts) => `0${parts.join(" ")}`,
  },
};

const FORMATS = {
  e164: { en: "International, without spaces", es: "Internacional, sin espacios" },
  spaced: { en: "International, with spaces", es: "Internacional, con espacios" },
  local: { en: "As written in that country", es: "Como se escribe en ese país" },
};

export function phone(country, format) {
  const { code, create, local } = COUNTRIES[country];
  const parts = create();
  if (format === "local") return local(parts);
  return format === "spaced" ? [code, ...parts].join(" ") : code + parts.join("");
}

export default {
  name: { en: "Test phone numbers", es: "Teléfonos de prueba" },
  about: {
    en: "Numbers that nobody has, kept by each country for films and series. Spain keeps none, so it is not here",
    es:
      "Números que no son de nadie, reservados por cada país para películas y series. España no reserva " +
      "ninguno, por eso no está",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "country",
      type: "select",
      label: { en: "Country", es: "País" },
      options: Object.fromEntries(Object.entries(COUNTRIES).map(([id, { name }]) => [id, name])),
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: FORMATS,
    },
    // There are 1,000 in the smallest range.
    howMany(500),
  ],

  run: ({ country, format, count }) => distinct(amount(count, 500), () => phone(country, format)).join("\n"),
};
