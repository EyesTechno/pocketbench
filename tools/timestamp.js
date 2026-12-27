import { fail } from "./fail.js";
import { readDate } from "./read-date.js";

// "-1700000000.5"
const NUMBER = /^(-?)0*(\d+)(?:\.(\d+))?$/;

// How many digits the number has says its unit: seconds, milliseconds, microseconds or nanoseconds. Each one from its
// first year on would be a date after the year 5000 in the one before. Returns the power of ten that gives
// milliseconds.
function powerOf(length) {
  if (length >= 18) return -6;
  if (length >= 15) return -3;
  return length >= 12 ? 0 : 3;
}

// Cuts the digits instead of dividing, which would round 1700000000.9999 to the next second.
function toMilliseconds([, sign, whole, decimals = ""]) {
  if (whole.length >= 20) return NaN;
  const digits = whole + decimals.padEnd(3, "0");
  const point = whole.length + powerOf(whole.length);
  const milliseconds = Number(digits.slice(0, point));
  if (!sign) return milliseconds;
  // Before 1970, the millisecond that has begun is the one below.
  const hasMore = /[1-9]/.test(digits.slice(point));
  return -milliseconds - (hasMore ? 1 : 0);
}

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
    const number = NUMBER.exec(input);
    const typed = number ? toMilliseconds(number) : readDate(input);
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
