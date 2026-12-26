import { fail } from "./fail.js";
import { twoDigits } from "./texts.js";

const DAY = 864e5;

const DATE = /^(\d{4})-(\d\d)-(\d\d)$/; // "2026-12-25"
const WEEK = /^(\d{4})-?W(\d\d?)(?:-?([1-7]))?$/i; // "2026-W52" or "2026-W52-5"

// Date.UTC takes the years below 100 for those of the twentieth century.
function dateToTime(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

const iso = (time) => new Date(time).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((to - from) / DAY);

// The Monday of week 1, which is the week with 4 January.
function firstMonday(year) {
  const time = dateToTime(year, 1, 4);
  return time - ((new Date(time).getUTCDay() + 6) % 7) * DAY;
}

const weeksIn = (year) => daysBetween(firstMonday(year), firstMonday(year + 1)) / 7;

// The first and last days of a year can belong to a week of the next one or the one before.
function weekYear(time) {
  const year = new Date(time).getUTCFullYear();
  if (time >= firstMonday(year + 1)) return year + 1;
  return time < firstMonday(year) ? year - 1 : year;
}

const bad = () =>
  fail(
    "Type a date such as 2026-12-25 or a week such as 2026-W52.",
    "Escribe una fecha como 2026-12-25 o una semana como 2026-W52.",
  );

function readDate(input) {
  const [year, month, day] = DATE.exec(input).slice(1).map(Number);
  const time = dateToTime(year, month, day);
  if (iso(time) !== input) throw bad();
  return time;
}

function readWeek(input) {
  const [year, week, day = 1] = WEEK.exec(input).slice(1).filter(Boolean).map(Number);
  const last = weeksIn(year);
  if (week < 1 || week > last) {
    throw fail(`${year} has weeks 1 to ${last}.`, `${year} tiene semanas de la 1 a la ${last}.`);
  }
  return firstMonday(year) + ((week - 1) * 7 + day - 1) * DAY;
}

// The day of the calendar on the wall, not the one of UTC.
function today() {
  const now = new Date();
  return iso(dateToTime(now.getFullYear(), now.getMonth() + 1, now.getDate()));
}

export default {
  name: { en: "Week number", es: "Número de semana" },
  about: {
    en: "Find the ISO week of a date, or the dates of a week",
    es: "Encuentra la semana ISO de una fecha, o las fechas de una semana",
  },
  category: "time",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Date or week (optional: today)", es: "Fecha o semana (opcional: hoy)" },
      example: "2027-01-01",
    },
  ],

  run({ text }, lang = "en") {
    const input = text.trim() || today();
    if (!DATE.test(input) && !WEEK.test(input)) throw bad();
    const time = DATE.test(input) ? readDate(input) : readWeek(input);
    const calendarYear = new Date(time).getUTCFullYear();
    if (calendarYear < 1 || calendarYear > 9998) throw bad();

    const year = weekYear(time);
    const daysSoFar = daysBetween(firstMonday(year), time);
    const week = Math.floor(daysSoFar / 7) + 1;
    const monday = time - (daysSoFar % 7) * DAY;
    const newYear = dateToTime(calendarYear, 1, 1);
    const dayOfYear = daysBetween(newYear, time) + 1;
    const daysInYear = daysBetween(newYear, dateToTime(calendarYear + 1, 1, 1));
    const isWholeWeek = WEEK.test(input) && !WEEK.exec(input)[3];
    const full = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeZone: "UTC" });
    return [
      { label: { en: "Week", es: "Semana" }, value: `${String(year).padStart(4, "0")}-W${twoDigits(week)}` },
      {
        label: { en: "From Monday to Sunday", es: "De lunes a domingo" },
        value: `${iso(monday)} / ${iso(monday + 6 * DAY)}`,
      },
      {
        label: isWholeWeek ? { en: "Its Monday", es: "Su lunes" } : { en: "Date", es: "Fecha" },
        value: full.format(time),
      },
      { label: { en: "Day of the year", es: "Día del año" }, value: `${dayOfYear} / ${daysInYear}` },
      { label: { en: "Weeks in the year", es: "Semanas del año" }, value: `${year}: ${weeksIn(year)}` },
    ];
  },
};
