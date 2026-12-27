import { fail } from "./fail.js";

const DAY = 864e5;

function read(text) {
  const time = /^\d{4}-\d\d-\d\d$/.test(text) ? Date.parse(text) : NaN;
  // Date.parse turns 31 February into March in some engines.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) {
    throw fail("Choose two dates.", "Elige dos fechas.");
  }
  return time;
}

// The whole months from one date to a later one.
function monthsBetween(from, to) {
  const start = new Date(from);
  const end = new Date(to);
  const years = end.getUTCFullYear() - start.getUTCFullYear();
  const months = years * 12 + end.getUTCMonth() - start.getUTCMonth();
  return end.getUTCDate() < start.getUTCDate() ? months - 1 : months;
}

// The same day some months later, or the last day of a shorter month.
function addMonths(time, months) {
  const start = new Date(time);
  const end = new Date(0);
  end.setUTCFullYear(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0);
  end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
  return end.getTime();
}

// How many of these days are not in a weekend.
function countWeekdays(from, days) {
  const first = new Date(from).getUTCDay();
  let count = Math.floor(days / 7) * 5;
  for (let i = 0; i < days % 7; i++) {
    const day = (first + i) % 7;
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

// { year: 1, day: 3 } as "1 year, 3 days".
function describe(amounts, lang) {
  const write = ([unit, amount]) =>
    new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long" }).format(amount);
  const present = Object.entries(amounts).filter(([, amount]) => amount);
  return present.map(write).join(", ") || "0";
}

export default {
  name: { en: "Days between dates", es: "Días entre fechas" },
  about: {
    en: "Count the days, weeks, months and weekdays between two dates",
    es: "Cuenta los días, semanas, meses y días laborables entre dos fechas",
  },
  category: "time",
  fields: [
    {
      id: "from",
      type: "date",
      label: { en: "From", es: "Desde" },
      example: "2026-01-31",
      max: "9999-12-31",
    },
    {
      id: "to",
      type: "date",
      label: { en: "To", es: "Hasta" },
      example: "2026-12-25",
      max: "9999-12-31",
    },
    {
      id: "last",
      type: "checkbox",
      label: { en: "Count the last day too", es: "Contar también el último día" },
    },
  ],

  run({ from, to, last }, lang = "en") {
    const times = [read(from), read(to)];
    const sign = times[1] < times[0] ? "-" : "";
    const start = Math.min(...times);
    const end = Math.max(...times) + (last ? DAY : 0);
    const days = Math.round((end - start) / DAY);
    const weekdays = countWeekdays(start, days);
    const months = monthsBetween(start, end);
    const inMonths = {
      year: Math.floor(months / 12),
      month: months % 12,
      day: Math.round((end - addMonths(start, months)) / DAY),
    };
    const inWeeks = { week: Math.floor(days / 7), day: days % 7 };
    return [
      { label: { en: "Days", es: "Días" }, value: sign + days },
      { label: { en: "Years, months and days", es: "Años, meses y días" }, value: sign + describe(inMonths, lang) },
      { label: { en: "Weeks and days", es: "Semanas y días" }, value: sign + describe(inWeeks, lang) },
      {
        label: { en: "Weekdays, Monday to Friday", es: "Días de lunes a viernes" },
        value: weekdays ? sign + weekdays : "0",
      },
    ];
  },
};
