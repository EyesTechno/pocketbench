import { fail } from "./fail.js";
import { amount, below, howMany } from "./random.js";
import { twoDigits } from "./texts.js";

const DAY = 86400000;
const SECONDS_IN_DAY = 86400;
const MOST = 1000;

const FORMATS = {
  date: { name: { en: "2026-12-31", es: "2026-12-31" }, write: (date) => date.toISOString().slice(0, 10) },
  datetime: {
    hasTime: true,
    name: { en: "2026-12-31T23:59:59Z (UTC)", es: "2026-12-31T23:59:59Z (UTC)" },
    write: (date) => date.toISOString().replace(".000", ""),
  },
  sql: {
    hasTime: true,
    name: { en: "2026-12-31 23:59:59", es: "2026-12-31 23:59:59" },
    write: (date) => date.toISOString().slice(0, 19).replace("T", " "),
  },
  unix: {
    hasTime: true,
    name: { en: "Unix timestamp, in seconds", es: "Marca de tiempo Unix, en segundos" },
    write: (date) => String(date / 1000),
  },
  day: {
    name: { en: "31/12/2026", es: "31/12/2026" },
    write: (date) =>
      `${twoDigits(date.getUTCDate())}/${twoDigits(date.getUTCMonth() + 1)}/${date.toISOString().slice(0, 4)}`,
  },
  month: {
    name: { en: "12/31/2026", es: "12/31/2026" },
    write: (date) =>
      `${twoDigits(date.getUTCMonth() + 1)}/${twoDigits(date.getUTCDate())}/${date.toISOString().slice(0, 4)}`,
  },
};

function read(text) {
  const time = /^\d{4}-\d\d-\d\d$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN;
  if (Number.isNaN(time)) throw fail("Choose both dates.", "Elige las dos fechas.");
  return time;
}

export default {
  name: { en: "Random dates", es: "Fechas al azar" },
  about: {
    en: "Dates between two days, with or without the time, to fill test data",
    es: "Fechas entre dos días, con o sin hora, para rellenar datos de prueba",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "from",
      type: "date",
      label: { en: "From", es: "Desde" },
      value: "2000-01-01",
    },
    {
      id: "to",
      type: "date",
      label: { en: "To (included)", es: "Hasta (incluido)" },
      value: "2030-12-31",
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: Object.fromEntries(Object.entries(FORMATS).map(([id, { name }]) => [id, name])),
    },
    {
      id: "sort",
      type: "checkbox",
      label: { en: "In order", es: "En orden" },
    },
    howMany(MOST),
  ],

  run({ from, to, format, sort, count }) {
    const start = read(from);
    const days = (read(to) - start) / DAY + 1;
    if (days < 1) throw fail("The first date is after the second.", "La primera fecha es posterior a la segunda.");
    const { write, hasTime } = FORMATS[format];
    const create = () => {
      const day = start + below(days) * DAY;
      return hasTime ? day + below(SECONDS_IN_DAY) * 1000 : day;
    };
    const times = Array.from({ length: amount(count, MOST) }, create);
    if (sort) times.sort((a, b) => a - b);
    return times.map((time) => write(new Date(time))).join("\n");
  },
};
