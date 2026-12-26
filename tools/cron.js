import { fail } from "./fail.js";
import { twoDigits } from "./texts.js";

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DAYS = "sun mon tue wed thu fri sat".split(" ");

const FIELDS = [
  { en: "minute", es: "minuto", min: 0, max: 59 },
  { en: "hour", es: "hora", min: 0, max: 23 },
  { en: "day of the month", es: "día del mes", min: 1, max: 31 },
  { en: "month", es: "mes", min: 1, max: 12, names: MONTHS },
  { en: "day of the week", es: "día de la semana", min: 0, max: 7, names: DAYS },
];

const SHORTCUTS = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

const TEXT = {
  en: {
    atTimes: (times) => `At ${times}`,
    everyMinute: "every minute",
    everyMinutes: (step) => `every ${step} minutes`,
    atMinutes: (list) => `at minute ${list}`,
    ofEveryHour: "of every hour",
    everyHours: (step) => `every ${step} hours`,
    duringHours: (list) => `during hours ${list}`,
    onDays: (list) => `on day ${list} of the month`,
    onWeekdays: (list) => `on ${list}`,
    andOnly: "and only",
    or: "or",
    inMonths: (list) => `in ${list}`,
    reboot: "Once, when the machine starts.",
    never: "Never: that date does not exist.",
    skipped: "  (skipped: the clock goes forward)",
    twice: "  (twice: the clock goes back)",
  },
  es: {
    atTimes: (times) => `A las ${times}`,
    everyMinute: "cada minuto",
    everyMinutes: (step) => `cada ${step} minutos`,
    atMinutes: (list) => `en el minuto ${list}`,
    ofEveryHour: "de cada hora",
    everyHours: (step) => `cada ${step} horas`,
    duringHours: (list) => `durante las horas ${list}`,
    onDays: (list) => `el día ${list} del mes`,
    onWeekdays: (list) => `los días: ${list}`,
    andOnly: "y solo",
    or: "o",
    inMonths: (list) => `en ${list}`,
    reboot: "Una vez, al arrancar la máquina.",
    never: "Nunca: esa fecha no existe.",
    skipped: "  (no existe: el reloj se adelanta)",
    twice: "  (dos veces: el reloj se atrasa)",
  },
};

const MINUTE = 6e4;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SUNDAY_AT_END = 7;
const MOST_TIMES = 6; // With more, the times are not listed one by one.
const RUNS = 10;
// "*", "5", "mon", "1-5" or "fri-sun", each with an optional step, such as "/15".
const PART = /^(?:(\*)|([a-z\d]+)(?:-([a-z\d]+))?)(?:\/(\d{1,2}))?$/i;

// Reads one of the five parts. `isAny` says whether it starts with "*", which changes how the two kinds of days
// combine.
function parse(text, { en, es, min, max, names = [] }) {
  const bad = (part) =>
    fail(
      `"${part}" is not valid for the ${en} (${min} to ${max}).`,
      `«${part}» no vale para: ${es} (de ${min} a ${max}).`,
    );
  const read = (word, part) => {
    const place = names.indexOf(word.toLowerCase());
    let number = /^\d{1,2}$/.test(word) ? Number(word) : NaN;
    if (place >= 0) number = place + (min === 1 ? 1 : 0);
    if (!(number >= min && number <= max)) throw bad(part);
    return number;
  };
  const hasTwoSundays = max === SUNDAY_AT_END;
  const values = new Set();
  for (const part of text.split(",")) {
    const [, star, first, last, every] = PART.exec(part) || [];
    if (!star && !first) throw bad(part);
    const step = every === undefined ? 1 : Number(every);
    const from = star ? min : read(first, part);
    let to = from;
    if (last) to = read(last, part);
    else if (star || every) to = max;
    if (hasTwoSundays && to === 0 && from) to = SUNDAY_AT_END; // "fri-sun"
    if (!step || from > to) throw bad(part);
    for (let value = from; value <= to; value += step) values.add(hasTwoSundays ? value % 7 : value);
  }
  return { values, list: [...values].sort((a, b) => a - b), isAny: text.startsWith("*"), text };
}

// The step of "*/5", if it is the same all the time: "*/7" restarts each hour, so it is only a real interval when it
// divides the range. 1 for "*".
function interval({ text }, range) {
  if (text === "*") return 1;
  const step = Number(/^\*\/(\d+)$/.exec(text)?.[1]);
  return range % step === 0 ? step : undefined;
}

function explainTime(minute, hour, lang) {
  const words = TEXT[lang];
  const join = (items) => new Intl.ListFormat(lang).format(items.map(String));
  if (minute.list.length * hour.list.length <= MOST_TIMES) {
    const times = hour.list.flatMap((h) => minute.list.map((m) => `${twoDigits(h)}:${twoDigits(m)}`));
    return words.atTimes(join(times));
  }
  const minuteStep = interval(minute, 60);
  let minutes = words.atMinutes(join(minute.list));
  if (minuteStep === 1) minutes = words.everyMinute;
  else if (minuteStep) minutes = words.everyMinutes(minuteStep);

  const hourStep = interval(hour, 24);
  let hours = words.duringHours(join(hour.list));
  if (hour.list.length === 24) hours = minuteStep ? "" : words.ofEveryHour;
  else if (hourStep) hours = words.everyHours(hourStep);

  const time = `${minutes} ${hours}`.trim();
  return time[0].toUpperCase() + time.slice(1);
}

function explainDays(day, week, lang) {
  const words = TEXT[lang];
  const join = (items) => new Intl.ListFormat(lang).format(items.map(String));
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" });
  // 1 January 2023 was a Sunday.
  const weekdayName = (number) => weekday.format(Date.UTC(2023, 0, 1 + number));
  const isEveryDay = day.list.length === 31 && day.isAny;
  const isAllWeek = week.list.length === 7 && week.isAny;
  const days = isEveryDay ? "" : words.onDays(join(day.list));
  const weekdays = isAllWeek ? "" : words.onWeekdays(join(week.list.map(weekdayName)));
  if (!days || !weekdays) return days || weekdays;
  return `${days} ${day.isAny || week.isAny ? words.andOnly : words.or} ${weekdays}`;
}

function explainMonths(month, lang) {
  if (month.list.length === 12) return "";
  const format = new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC" });
  const names = month.list.map((number) => format.format(Date.UTC(2023, number - 1, 1)));
  return TEXT[lang].inMonths(new Intl.ListFormat(lang).format(names));
}

function explain([minute, hour, day, month, week], lang) {
  const parts = [explainTime(minute, hour, lang), explainDays(day, week, lang), explainMonths(month, lang)];
  return `${parts.filter(Boolean).join(", ")}.`;
}

// Walks days, then hours and minutes, on a clock without time changes.
function* nextRuns([minute, hour, day, month, week], from) {
  const start = Math.floor(from / MINUTE) * MINUTE + MINUTE;
  const firstDay = Math.floor(start / DAY) * DAY;
  const matchesDay = (date) => {
    const isInMonth = day.values.has(date.getUTCDate());
    const isInWeek = week.values.has(date.getUTCDay());
    // Classic cron rule: with both days restricted, either one is enough.
    return day.isAny || week.isAny ? isInMonth && isInWeek : isInMonth || isInWeek;
  };
  // 29 February can be eight years away, around 2100.
  for (let i = 0; i < 366 * 9; i++) {
    const midnight = firstDay + i * DAY;
    const date = new Date(midnight);
    if (!month.values.has(date.getUTCMonth() + 1) || !matchesDay(date)) continue;
    for (const h of hour.list) {
      for (const m of minute.list) {
        const time = midnight + h * HOUR + m * MINUTE;
        if (time >= start) yield time;
      }
    }
  }
}

// What a clock change does to a time of the clock on the wall, given as if it were UTC.
function clockChange(wall, lang) {
  const time = new Date(wall);
  const hours = time.getUTCHours();
  const minutes = time.getUTCMinutes();
  const date = new Date(time.getUTCFullYear(), time.getUTCMonth(), time.getUTCDate(), hours, minutes);
  const isSameTime = (other) => other.getHours() === hours && other.getMinutes() === minutes;
  if (!isSameTime(date)) return TEXT[lang].skipped;

  // The same time comes again later if the clock goes back.
  const offset = (days) => new Date(date.getTime() + days * DAY).getTimezoneOffset();
  const back = offset(1) - offset(-1);
  const again = new Date(date.getTime() + back * MINUTE);
  return back > 0 && isSameTime(again) ? TEXT[lang].twice : "";
}

// The time of the clock on the wall, as if it were UTC.
function wallTime(now) {
  const date = new Date(now);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes());
}

// "/usr/bin/backup" or "node", but not "MON" or "?": six fields are a schedule with seconds, which is another thing.
const COMMAND = new RegExp(`^(?!(?:${DAYS.join("|")})\\b)(?:[~.$/]|\\w*[a-z]{2})`, "i");

// The schedule of a line of a crontab, which ends in its command, or of a YAML file.
function findSchedule(text) {
  const value = text
    .trim()
    .replace(/^(?:-\s*)?(?:cron|schedule)\s*:\s*/i, "")
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim();
  const words = value.split(/\s+/);
  if (words[0].startsWith("@")) return words[0];
  return COMMAND.test(words[5] ?? "") ? words.slice(0, 5).join(" ") : value;
}

export default {
  name: { en: "Cron expression", es: "Expresión cron" },
  about: {
    en: "Explain a cron schedule and see its next runs",
    es: "Explica un horario de cron y mira sus próximas ejecuciones",
  },
  category: "time",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Cron expression", es: "Expresión cron" },
      example: "30 9 * * mon-fri",
    },
    {
      id: "zone",
      type: "select",
      label: { en: "Clock", es: "Reloj" },
      options: { utc: { en: "UTC", es: "UTC" }, local: { en: "My time zone", es: "Mi zona horaria" } },
    },
  ],

  run({ text, zone }, lang = "en", now = Date.now()) {
    const input = findSchedule(text);
    if (/^@reboot$/i.test(input)) return TEXT[lang].reboot;
    const shortcut = input.toLowerCase();
    const schedule = Object.hasOwn(SHORTCUTS, shortcut) ? SHORTCUTS[shortcut] : input;
    const parts = schedule.split(/\s+/);
    if (parts.length !== FIELDS.length) {
      throw fail(
        "Type five fields: minute, hour, day, month and day of the week.",
        "Escribe cinco campos: minuto, hora, día, mes y día de la semana.",
      );
    }
    const fields = parts.map((part, i) => parse(part, FIELDS[i]));
    const isLocal = zone === "local";
    const runs = [];
    for (const time of nextRuns(fields, isLocal ? wallTime(now) : now)) {
      const shown = new Date(time).toISOString().slice(0, 16).replace("T", " ");
      runs.push(shown + (isLocal ? clockChange(time, lang) : ""));
      if (runs.length === RUNS) break;
    }
    return [
      { label: { en: "Meaning", es: "Significado" }, value: explain(fields, lang) },
      {
        label: { en: "Next runs", es: "Próximas ejecuciones" },
        value: runs.join("\n") || TEXT[lang].never,
      },
    ];
  },
};
