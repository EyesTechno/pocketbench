import { ACCOUNTS } from "./iban-accounts.js";
import { COMPLETE, ibanCheck } from "./iban-checks.js";
import { amount, digits, distinct, howMany } from "./random.js";

const HAS_NO_CHECK = "undefined";

function createAccount(country) {
  const account = ACCOUNTS[country].replace(/\{(\d+)\}/g, (all, length) => digits(Number(length)));
  const complete = COMPLETE[country]?.(account) ?? account;
  // Some have no check digit: one in eleven in several countries, and ten in eleven in Norway.
  return complete.includes(HAS_NO_CHECK) ? createAccount(country) : complete;
}

function createIban(country) {
  const account = createAccount(country);
  return country + ibanCheck(country, account) + account;
}

export default {
  name: { en: "Test IBAN generator", es: "Generar IBAN de prueba" },
  about: {
    en: "Accounts of 89 countries with the right check digits, at a bank with a made-up code, only to test software",
    es:
      "Cuentas de 89 países con los dígitos de control correctos, de un banco con un código inventado, solo para " +
      "probar programas",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "country",
      type: "country",
      label: { en: "Country", es: "País" },
      countries: Object.keys(ACCOUNTS),
      value: "ES",
    },
    {
      id: "spaces",
      type: "checkbox",
      label: { en: "In groups of four", es: "En grupos de cuatro" },
    },
    howMany(1000, "1"),
  ],

  run: ({ country, spaces, count }) =>
    distinct(amount(count, 1000), () => {
      const iban = createIban(country);
      return spaces ? iban.replace(/(.{4})(?=.)/g, "$1 ") : iban;
    }).join("\n"),
};
