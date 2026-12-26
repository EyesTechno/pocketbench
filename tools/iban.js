import { amount, digits, distinct, howMany } from "./random.js";
import { twoDigits } from "./texts.js";

// The remainder of a long number, digit by digit. A letter counts as two digits: A is 10 and Z is 35.
function remainder(text) {
  const digits = text.replace(/[A-Z]/g, (letter) => letter.charCodeAt(0) - 55);
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0);
}

// ISO 13616 and ISO 7064 (97-10): with the country and 00 at the end, what is missing to 98.
export const ibanCheck = (country, account) => twoDigits(98 - remainder(`${account}${country}00`));

const WEIGHTS = [1, 2, 4, 8, 5, 10, 9, 7, 3, 6];

function spanishDigit(text) {
  const sum = [...text].reduce((total, digit, i) => total + Number(digit) * WEIGHTS[i], 0);
  const check = 11 - (sum % 11);
  if (check === 11) return 0;
  return check === 10 ? 1 : check;
}

// The two check digits of a Spanish account: the first for the bank and branch, the second for the account.
export const spanishCheck = (bank, account) => `${spanishDigit(`00${bank}`)}${spanishDigit(account)}`;

// No bank has a code made of zeros: neither in the list of the Banco de España nor in the Bankleitzahlendatei of the
// Bundesbank. So these accounts cannot exist.

const COUNTRIES = {
  ES: () => {
    const bank = `0000${digits(4)}`;
    const account = digits(10);
    return bank + spanishCheck(bank, account) + account;
  },
  DE: () => `00000000${digits(10)}`,
};

export default {
  name: { en: "Test IBAN generator", es: "Generar IBAN de prueba" },
  about: {
    en: "Spanish and German accounts with the right check digits, at a bank that does not exist, only to test software",
    es:
      "Cuentas de España y Alemania con los dígitos de control correctos, de un banco que no existe, solo para " +
      "probar programas",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "country",
      type: "select",
      label: { en: "Country", es: "País" },
      options: { ES: { en: "Spain", es: "España" }, DE: { en: "Germany", es: "Alemania" } },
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
      const account = COUNTRIES[country]();
      const iban = country + ibanCheck(country, account) + account;
      return spaces ? iban.replace(/(.{4})(?=.)/g, "$1 ") : iban;
    }).join("\n"),
};
