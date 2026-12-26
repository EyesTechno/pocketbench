import { fail } from "./fail.js";
import { amount, below, howMany } from "./random.js";

const DAY = 86400000;
const two = (n) => String(n).padStart(2, "0");
const FORMATS = {
  date: { name: { en: "2026-12-31", es: "2026-12-31" }, write: (d) => d.toISOString().slice(0, 10) },
  datetime: { name: { en: "2026-12-31T23:59:59Z (UTC)", es: "2026-12-31T23:59:59Z (UTC)" }, write: (d) => d.toISOString().replace(".000", "") },
  sql: { name: { en: "2026-12-31 23:59:59", es: "2026-12-31 23:59:59" }, write: (d) => d.toISOString().slice(0, 19).replace("T", " ") },
  unix: { name: { en: "Unix timestamp, in seconds", es: "Marca de tiempo Unix, en segundos" }, write: (d) => String(d / 1000) },
  day: { name: { en: "31/12/2026", es: "31/12/2026" }, write: (d) => `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.toISOString().slice(0, 4)}` },
  month: { name: { en: "12/31/2026", es: "12/31/2026" }, write: (d) => `${two(d.getUTCMonth() + 1)}/${two(d.getUTCDate())}/${d.toISOString().slice(0, 4)}` },
};
const read = (text) => { const t = /^\d{4}-\d\d-\d\d$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN; if (Number.isNaN(t)) throw fail("Choose both dates.", "Elige las dos fechas."); return t; };

export default {
  name: { en: "Random dates", es: "Fechas al azar" },
  about: { en: "Dates between two days, with or without the time, to fill test data", es: "Fechas entre dos días, con o sin hora, para rellenar datos de prueba" },
  category: "generate",
  again: true,
  fields: [
    { id: "from", type: "date", label: { en: "From", es: "Desde" }, value: "2000-01-01" },
    { id: "to", type: "date", label: { en: "To (included)", es: "Hasta (incluido)" }, value: "2030-12-31" },
    { id: "format", type: "select", label: { en: "Format", es: "Formato" }, options: Object.fromEntries(Object.entries(FORMATS).map(([id, { name }]) => [id, name])) },
    { id: "sort", type: "checkbox", label: { en: "In order", es: "En orden" } },
    howMany(1000),
  ],
  run({ from, to, format, sort, count }) {
    const start = read(from), days = (read(to) - start) / DAY + 1;
    if (days < 1) throw fail("The first date is after the second.", "La primera fecha es posterior a la segunda.");
    const list = Array.from({ length: amount(count, 1000) }, () => start + below(days) * DAY + (["datetime", "sql", "unix"].includes(format) ? below(86400) * 1000 : 0));
    return (sort ? list.sort((a, b) => a - b) : list).map((t) => FORMATS[format].write(new Date(t))).join("\n");
  },
};
