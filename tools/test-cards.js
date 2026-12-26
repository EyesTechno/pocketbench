import { amount, below, digits, howMany, pick, toCsv, toJson } from "./random.js";
import { same, twoDigits } from "./texts.js";

// Public test numbers: https://docs.stripe.com/testing
const CARDS = [
  ["visa", "Visa", "4242424242424242"],
  ["visa", "Visa", "4000056655665556"],
  ["mastercard", "Mastercard", "5555555555554444"],
  ["mastercard", "Mastercard", "2223003122003222"],
  ["mastercard", "Mastercard", "5200828282828210"],
  ["mastercard", "Mastercard", "5105105105105100"],
  ["amex", "American Express", "378282246310005"],
  ["amex", "American Express", "371449635398431"],
  ["discover", "Discover", "6011111111111117"],
  ["discover", "Discover", "6011000990139424"],
  ["diners", "Diners Club", "3056930009020004"],
  ["diners", "Diners Club", "36227206271667"],
  ["jcb", "JCB", "3566002020360505"],
  ["unionpay", "UnionPay", "6200000000000005"],
  ["declined", "Visa", "4000000000000002"],
  ["funds", "Visa", "4000000000009995"],
  ["expired", "Visa", "4000000000000069"],
  ["cvc", "Visa", "4000000000000127"],
  ["processing", "Visa", "4000000000000119"],
];

const ERRORS = {
  declined: { en: "Fails: declined", es: "Falla: rechazada" },
  funds: { en: "Fails: not enough money", es: "Falla: sin fondos" },
  expired: { en: "Fails: expired card", es: "Falla: tarjeta caducada" },
  cvc: { en: "Fails: wrong security code", es: "Falla: código de seguridad incorrecto" },
  processing: { en: "Fails: processing error", es: "Falla: error al procesarla" },
};

const WORKING = CARDS.filter(([kind]) => !ERRORS[kind]);

const KINDS = {
  any: { en: "Any that works", es: "Cualquiera que funcione" },
  ...Object.fromEntries(WORKING.map(([id, name]) => [id, same(name)])),
  ...ERRORS,
};

function create(kind) {
  const [, brand, number] = pick(kind === "any" ? WORKING : CARDS.filter(([id]) => id === kind));
  const month = twoDigits(1 + below(12));
  const year = String(new Date().getUTCFullYear() + 1 + below(4)).slice(2);
  return { brand, number, expiry: `${month}/${year}`, cvc: digits(brand === "American Express" ? 4 : 3) };
}

export default {
  name: { en: "Test card numbers", es: "Tarjetas de prueba" },
  about: {
    en: "The public numbers that Stripe gives to test payments, good and failed. They never move money",
    es: "Los números públicos que da Stripe para probar pagos, buenos y fallidos. Nunca mueven dinero",
  },
  category: "generate",
  again: true,
  file: ({ format }) => (format === "number" ? undefined : `cards.${format}`),
  fields: [
    {
      id: "kind",
      type: "select",
      label: { en: "Card", es: "Tarjeta" },
      options: KINDS,
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: {
        number: { en: "Only the number", es: "Solo el número" },
        csv: {
          en: "CSV, with date and security code",
          es: "CSV, con fecha y código de seguridad",
        },
        json: {
          en: "JSON, with date and security code",
          es: "JSON, con fecha y código de seguridad",
        },
      },
    },
    howMany(100, "1"),
  ],

  run({ kind, format, count }) {
    const rows = Array.from({ length: amount(count, 100) }, () => create(kind));
    if (format === "json") return toJson(rows);
    if (format === "csv") return toCsv(rows);
    const parts = [{ label: { en: "Number", es: "Número" }, value: rows.map((card) => card.number).join("\n") }];
    if (rows.length === 1) {
      parts.push(
        { label: { en: "Date", es: "Fecha" }, value: rows[0].expiry },
        { label: { en: "Security code", es: "Código de seguridad" }, value: rows[0].cvc },
      );
    }
    return parts;
  },
};
