import { fail } from "./fail.js";

const DAY = 864e5;
const read = (text) => {
  const t = /^\d{4}-\d\d-\d\d$/.test(text) ? Date.parse(text) : NaN;
  // Date.parse turns 31 February into March in some engines.
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== text) throw fail("Choose two dates.", "Elige dos fechas.");
  return t;
};
// The same day some months later, or the last day of a shorter month.
const addMonths = (t, months) => {
  const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + months;
  const at = new Date(0);
  at.setUTCFullYear(y, m + 1, 0);
  at.setUTCDate(Math.min(d.getUTCDate(), at.getUTCDate()));
  return at.getTime();
};
const weekdays = (from, days) => {
  let count = Math.floor(days / 7) * 5;
  for (let i = 0, d = new Date(from).getUTCDay(); i < days % 7; i++) if ((d + i) % 7 % 6) count++;
  return count;
};

export default {
  name: { en: "Days between dates", es: "Días entre fechas" },
  about: { en: "Count the days, weeks, months and weekdays between two dates", es: "Cuenta los días, semanas, meses y días laborables entre dos fechas" },
  category: "time",
  fields: [
    { id: "from", type: "date", label: { en: "From", es: "Desde" }, example: "2026-01-31", max: "9999-12-31" },
    { id: "to", type: "date", label: { en: "To", es: "Hasta" }, example: "2026-12-25", max: "9999-12-31" },
    { id: "last", type: "checkbox", label: { en: "Count the last day too", es: "Contar también el último día" } },
  ],
  run({ from, to, last }, lang = "en") {
    let a = read(from), b = read(to);
    const sign = b < a ? "-" : "";
    if (sign) [a, b] = [b, a];
    if (last) b += DAY;
    const days = Math.round((b - a) / DAY), x = new Date(a), y = new Date(b);
    const months = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth() - (y.getUTCDate() < x.getUTCDate() ? 1 : 0);
    const parts = { year: Math.floor(months / 12), month: months % 12, day: Math.round((b - addMonths(a, months)) / DAY) };
    const words = (o) => Object.entries(o).filter(([, n]) => n).map(([unit, n]) => new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long" }).format(n)).join(", ") || "0";
    return [
      { label: { en: "Days", es: "Días" }, value: sign + days },
      { label: { en: "Years, months and days", es: "Años, meses y días" }, value: sign + words(parts) },
      { label: { en: "Weeks and days", es: "Semanas y días" }, value: sign + words({ week: Math.floor(days / 7), day: days % 7 }) },
      { label: { en: "Weekdays, Monday to Friday", es: "Días de lunes a viernes" }, value: sign + weekdays(a, days) },
    ];
  },
};
