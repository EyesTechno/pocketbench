import { fail } from "./fail.js";

const DAY = 864e5;
const date = (y, m, d) => { const t = new Date(0); t.setUTCFullYear(y, m, d); return t.getTime(); };
const iso = (t) => new Date(t).toISOString().slice(0, 10);
// The Monday of week 1, which is the week with 4 January.
const first = (year) => { const t = date(year, 0, 4); return t - ((new Date(t).getUTCDay() + 6) % 7) * DAY; };
const weeks = (year) => Math.round((first(year + 1) - first(year)) / DAY / 7);

export default {
  name: { en: "Week number", es: "Número de semana" },
  about: { en: "Find the ISO week of a date, or the dates of a week", es: "Encuentra la semana ISO de una fecha, o las fechas de una semana" },
  category: "time",
  fields: [{ id: "text", type: "text", label: { en: "Date or week", es: "Fecha o semana" }, example: "2027-01-01" }],
  run({ text }, lang = "en") {
    const input = text.trim(), day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(input), week = /^(\d{4})-?W(\d\d?)(?:-?([1-7]))?$/i.exec(input);
    const bad = () => fail("Type a date such as 2026-12-25 or a week such as 2026-W52.", "Escribe una fecha como 2026-12-25 o una semana como 2026-W52.");
    let t;
    if (day) { t = date(Number(day[1]), day[2] - 1, Number(day[3])); if (iso(t) !== input) throw bad(); }
    else if (week) {
      const year = Number(week[1]), n = Number(week[2]);
      if (n < 1 || n > weeks(year)) throw fail(`${year} has weeks 1 to ${weeks(year)}.`, `${year} tiene semanas de la 1 a la ${weeks(year)}.`);
      t = first(year) + ((n - 1) * 7 + Number(week[3] || 1) - 1) * DAY;
    } else throw bad();
    const d = new Date(t), y = d.getUTCFullYear();
    if (y < 1 || y > 9998) throw bad();
    // The first and last days of a year can belong to a week of the next one or the one before.
    const year = t >= first(y + 1) ? y + 1 : t < first(y) ? y - 1 : y, days = Math.round((t - first(year)) / DAY), n = Math.floor(days / 7) + 1;
    const monday = t - (days % 7) * DAY, long = (x) => new Intl.DateTimeFormat(lang, { dateStyle: "full", timeZone: "UTC" }).format(x);
    const all = Math.round((date(y + 1, 0, 1) - date(y, 0, 1)) / DAY);
    return [
      { label: { en: "Week", es: "Semana" }, value: `${String(year).padStart(4, "0")}-W${String(n).padStart(2, "0")}` },
      { label: { en: "From Monday to Sunday", es: "De lunes a domingo" }, value: `${iso(monday)} / ${iso(monday + 6 * DAY)}` },
      { label: week && !week[3] ? { en: "Its Monday", es: "Su lunes" } : { en: "Date", es: "Fecha" }, value: long(t) },
      { label: { en: "Day of the year", es: "Día del año" }, value: `${Math.round((t - date(y, 0, 1)) / DAY) + 1} / ${all}` },
      { label: { en: "Weeks in the year", es: "Semanas del año" }, value: `${year}: ${weeks(year)}` },
    ];
  },
};
