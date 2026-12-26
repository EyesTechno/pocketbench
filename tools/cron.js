import { fail } from "./fail.js";

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), DAYS = "sun mon tue wed thu fri sat".split(" ");
const FIELDS = [
  { en: "minute", es: "minuto", min: 0, max: 59 },
  { en: "hour", es: "hora", min: 0, max: 23 },
  { en: "day of the month", es: "día del mes", min: 1, max: 31 },
  { en: "month", es: "mes", min: 1, max: 12, names: MONTHS },
  { en: "day of the week", es: "día de la semana", min: 0, max: 7, names: DAYS },
];
const SHORT = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };

function parse(text, { en, es, min, max, names = [] }) {
  const bad = (part) => fail(`"${part}" is not valid for the ${en} (${min} to ${max}).`, `«${part}» no vale para: ${es} (de ${min} a ${max}).`);
  const number = (s, part) => {
    const named = names.indexOf(s.toLowerCase()), n = named >= 0 ? named + (min === 1 ? 1 : 0) : /^\d{1,2}$/.test(s) ? Number(s) : NaN;
    if (!(n >= min && n <= max)) throw bad(part);
    return n;
  };
  const values = new Set();
  for (const part of text.split(",")) {
    const m = /^(?:(\*)|([a-z\d]+)(?:-([a-z\d]+))?)(?:\/(\d{1,2}))?$/i.exec(part);
    if (!m) throw bad(part);
    const step = m[4] === undefined ? 1 : Number(m[4]);
    const from = m[1] ? min : number(m[2], part);
    let to = m[1] ? max : m[3] ? number(m[3], part) : m[4] ? max : from;
    if (max === 7 && to === 0 && from) to = 7; // "fri-sun"
    if (!step || from > to) throw bad(part);
    for (let n = from; n <= to; n += step) values.add(max === 7 ? n % 7 : n);
  }
  return { values, list: [...values].sort((a, b) => a - b), any: text.startsWith("*"), text };
}

function explain([minute, hour, day, month, week], lang) {
  const en = lang === "en";
  const join = (items) => new Intl.ListFormat(lang).format(items);
  const two = (n) => String(n).padStart(2, "0");
  const month_ = (n) => new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC" }).format(Date.UTC(2023, n - 1, 1));
  const day_ = (n) => new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2023, 0, 1 + n));
  const every = (f, one, many) => {
    const step = /^\*\/(\d+)$/.exec(f.text)?.[1];
    // "*/7" restarts each hour, so it is only a real interval when it divides the range.
    return f.text === "*" || step === "1" ? (en ? `every ${one}` : `cada ${one}`) : step && many && (many.of % step === 0) ? (en ? `every ${step} ${many.name}` : `cada ${step} ${many.name}`) : null;
  };
  let time;
  if (minute.list.length * hour.list.length <= 6) time = (en ? "At " : "A las ") + join(hour.list.flatMap((h) => minute.list.map((m) => `${two(h)}:${two(m)}`)));
  else {
    const m = every(minute, en ? "minute" : "minuto", { of: 60, name: en ? "minutes" : "minutos" }) || (en ? `at minute ${join(minute.list.map(String))}` : `en el minuto ${join(minute.list.map(String))}`);
    const h = hour.list.length === 24 ? (minute.text === "*" || m.startsWith(en ? "every" : "cada") ? "" : en ? "of every hour" : "de cada hora") : every(hour, "", { of: 24, name: en ? "hours" : "horas" }) || (en ? `during hours ${join(hour.list.map(String))}` : `durante las horas ${join(hour.list.map(String))}`);
    time = `${m} ${h}`.trim();
    time = time[0].toUpperCase() + time.slice(1);
  }
  const days = day.list.length === 31 && day.any ? "" : en ? `on day ${join(day.list.map(String))} of the month` : `el día ${join(day.list.map(String))} del mes`;
  const weeks = week.list.length === 7 && week.any ? "" : en ? `on ${join(week.list.map(day_))}` : `los días: ${join(week.list.map(day_))}`;
  const both = days && weeks ? `${days} ${day.any || week.any ? (en ? "and only" : "y solo") : en ? "or" : "o"} ${weeks}` : days || weeks;
  const months = month.list.length === 12 ? "" : en ? `in ${join(month.list.map(month_))}` : `en ${join(month.list.map(month_))}`;
  return [time, both, months].filter(Boolean).join(", ") + ".";
}

// Walks days, then hours and minutes, on a clock without time changes.
function* next([minute, hour, day, month, week], from) {
  const start = Math.floor(from / 6e4) * 6e4 + 6e4, first = new Date(start);
  const midnight = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate());
  // 29 February can be eight years away, around 2100.
  for (let i = 0; i < 366 * 9; i++) {
    const at = midnight + i * 864e5, d = new Date(at);
    if (!month.values.has(d.getUTCMonth() + 1)) continue;
    const inDay = day.values.has(d.getUTCDate()), inWeek = week.values.has(d.getUTCDay());
    // Classic cron rule: with both days restricted, either one is enough.
    if (!(day.any || week.any ? inDay && inWeek : inDay || inWeek)) continue;
    for (const h of hour.list) for (const m of minute.list) { const t = at + h * 36e5 + m * 6e4; if (t >= start) yield t; }
  }
}

// What a clock change does to a time of the clock on the wall, given as if it were UTC.
function change(wall, lang) {
  const w = new Date(wall), parts = [w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), w.getUTCHours(), w.getUTCMinutes()], date = new Date(...parts);
  if (date.getHours() !== parts[3] || date.getMinutes() !== parts[4]) return lang === "en" ? "  (skipped: the clock goes forward)" : "  (no existe: el reloj se adelanta)";
  // The same time comes again later if the clock goes back.
  const back = new Date(date.getTime() + 864e5).getTimezoneOffset() - new Date(date.getTime() - 864e5).getTimezoneOffset(), again = new Date(date.getTime() + back * 6e4);
  return back > 0 && again.getHours() === parts[3] && again.getMinutes() === parts[4] ? (lang === "en" ? "  (twice: the clock goes back)" : "  (dos veces: el reloj se atrasa)") : "";
}

export default {
  name: { en: "Cron expression", es: "Expresión cron" },
  about: { en: "Explain a cron schedule and see its next runs", es: "Explica un horario de cron y mira sus próximas ejecuciones" },
  category: "time",
  fields: [
    { id: "text", type: "text", label: { en: "Cron expression", es: "Expresión cron" }, example: "30 9 * * mon-fri" },
    { id: "zone", type: "select", label: { en: "Clock", es: "Reloj" }, options: { utc: { en: "UTC", es: "UTC" }, local: { en: "My time zone", es: "Mi zona horaria" } } },
  ],
  run({ text, zone }, lang = "en", now = Date.now()) {
    const input = text.trim(), short = SHORT[input.toLowerCase()];
    if (/^@reboot$/i.test(input)) return lang === "en" ? "Once, when the machine starts." : "Una vez, al arrancar la máquina.";
    const parts = (short || input).split(/\s+/);
    if (parts.length !== 5) throw fail("Type five fields: minute, hour, day, month and day of the week.", "Escribe cinco campos: minuto, hora, día, mes y día de la semana.");
    const fields = parts.map((p, i) => parse(p, FIELDS[i]));
    const local = zone === "local", d = new Date(now);
    // The wall clock is handled as if it were UTC.
    const wall = local ? Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) : now;
    const runs = [];
    for (const t of next(fields, wall)) { runs.push(new Date(t).toISOString().slice(0, 16).replace("T", " ") + (local ? change(t, lang) : "")); if (runs.length === 10) break; }
    return [
      { label: { en: "Meaning", es: "Significado" }, value: explain(fields, lang) },
      { label: { en: "Next runs", es: "Próximas ejecuciones" }, value: runs.join("\n") || (lang === "en" ? "Never: that date does not exist." : "Nunca: esa fecha no existe.") },
    ];
  },
};
