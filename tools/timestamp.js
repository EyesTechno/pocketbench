import { fail } from "./fail.js";
import { readDate } from "./read-date.js";

// Numbers of 12 digits or more are milliseconds; shorter ones are seconds.
const toMilliseconds = (number) => Math.round(Math.abs(number) >= 1e11 ? number : number * 1000);

export default {
  name: { en: "Unix timestamp", es: "Fecha Unix" },
  about: {
    en: "Turn a timestamp into a date, or a date into a timestamp",
    es: "Pasa una marca de tiempo a fecha, o al revés",
  },
  category: "time",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Timestamp or ISO date (optional: now)", es: "Marca de tiempo o fecha ISO (opcional: ahora)" },
      example: "1700000000",
    },
  ],

  live: ({ text }) => !text.trim(),

  run({ text }) {
    const input = text.trim();
    const isNumber = /^-?\d+(?:\.\d+)?$/.test(input);
    const typed = isNumber ? toMilliseconds(Number(input)) : readDate(input);
    const date = new Date(input ? typed : Date.now());

    if (Number.isNaN(date.getTime())) {
      throw fail(
        "Type a timestamp or a date such as 2026-01-31.",
        "Escribe una marca de tiempo o una fecha como 2026-01-31.",
      );
    }
    return [
      { label: { en: "ISO date (UTC)", es: "Fecha ISO (UTC)" }, value: date.toISOString() },
      { label: { en: "Seconds", es: "Segundos" }, value: String(Math.floor(date.getTime() / 1000)) },
      { label: { en: "Milliseconds", es: "Milisegundos" }, value: String(date.getTime()) },
    ];
  },
};
