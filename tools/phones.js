import { fail } from "./fail.js";
import { fillMask, maskAbroad, maskAtHome } from "./phone-masks.js";
import { CALLING_CODES, hasBothKinds, PHONE_COUNTRIES, planOf } from "./phone-plans.js";
import { amount, below, distinct, howMany, pick } from "./random.js";

const MOST = 500;

const FORMATS = {
  e164: { en: "International, without spaces", es: "Internacional, sin espacios" },
  spaced: { en: "International, with spaces", es: "Internacional, con espacios" },
  local: { en: "As written in that country", es: "Como se escribe en ese país" },
};

const WHOSE = {
  nobody: {
    en: "Numbers: nobody has them, that country keeps them for fiction",
    es: "Números: no son de nadie, ese país los reserva para la ficción",
  },
  somebody: {
    en: "Numbers: could be someone's, do not call them or send them messages",
    es: "Números: podrían ser de alguien, no llames ni les envíes mensajes",
  },
};

function createNumber({ code, trunk, masks }, format) {
  const mask = pick(masks);
  const nextDigit = () => below(10);
  if (format === "local") return fillMask(maskAtHome(mask), nextDigit);
  const number = `+${code} ${fillMask(maskAbroad(mask, trunk), nextDigit)}`;
  return format === "spaced" ? number : number.replaceAll(" ", "");
}

export const phone = (country, format) => createNumber(planOf(country), format);

export default {
  name: { en: "Test phone numbers", es: "Teléfonos de prueba" },
  about: {
    en: "Well-formed numbers of any country. A few countries keep some that nobody has, and those are used there",
    es: "Números bien formados de cualquier país. Algunos países reservan unos que no son de nadie, y ahí se usan esos",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "country",
      type: "country",
      label: { en: "Country", es: "País" },
      countries: PHONE_COUNTRIES,
      callingCodes: CALLING_CODES,
      value: "US",
    },
    {
      id: "kind",
      type: "select",
      label: { en: "Kind", es: "Tipo" },
      options: { mobile: { en: "Mobile", es: "Móvil" }, landline: { en: "Landline", es: "Fijo" } },
      when: ({ country }) => hasBothKinds(country),
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: FORMATS,
    },
    howMany(MOST),
  ],

  run({ country, kind, format, count }) {
    const plan = planOf(country, kind);
    const total = amount(count, MOST);
    if (total > plan.total) {
      throw fail(`That country only keeps ${plan.total} of these.`, `Ese país solo reserva ${plan.total} de estos.`);
    }
    const numbers = distinct(total, () => createNumber(plan, format));
    return [{ label: plan.isReserved ? WHOSE.nobody : WHOSE.somebody, value: numbers.join("\n") }];
  },
};
