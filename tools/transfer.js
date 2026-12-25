import { fail } from "./fail.js";

const same = (list) => Object.fromEntries(list.map((k) => [k, { en: k, es: k }]));
const SIZE = { kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
const SPEED = { "kbit/s": 125, "Mbit/s": 125e3, "Gbit/s": 125e6, "kB/s": 1e3, "MB/s": 1e6, "MiB/s": 1024 ** 2 };
const COMMON = [["4G", 30], ["100 Mbit/s", 100], ["5G", 300], ["600 Mbit/s", 600], ["1 Gbit/s", 1000], ["10 Gbit/s", 10000]];

function time(seconds, lang) {
  const say = (n, unit, digits = 0) => new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long", maximumFractionDigits: digits }).format(n);
  if (seconds < 1) return say(seconds * 1000, "millisecond", 1);
  if (seconds < 10) return say(seconds, "second", 1);
  let left = Math.round(seconds);
  const parts = [];
  for (const [unit, n] of [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]]) { const k = Math.floor(left / n); left -= k * n; if (k) parts.push(say(k, unit)); }
  return parts.slice(0, 3).join(", ");
}

export default {
  name: { en: "Download time", es: "Tiempo de descarga" },
  about: { en: "How long a file takes to download or upload at a given speed", es: "Cuánto tarda en bajar o subir un archivo a una velocidad" },
  category: "web",
  fields: [
    { id: "size", type: "number", label: { en: "Size", es: "Tamaño" }, value: "4.7", min: 0, step: "any" },
    { id: "unit", type: "select", label: { en: "Size unit", es: "Unidad del tamaño" }, options: same(Object.keys(SIZE)), value: "GB" },
    { id: "speed", type: "number", label: { en: "Speed", es: "Velocidad" }, value: "100", min: 0, step: "any" },
    { id: "rate", type: "select", label: { en: "Speed unit", es: "Unidad de la velocidad" }, options: same(Object.keys(SPEED)), value: "Mbit/s" },
    { id: "loss", type: "number", label: { en: "Speed lost on the way (%)", es: "Velocidad que se pierde por el camino (%)" }, value: "0", min: 0, max: 99, step: "any" },
  ],
  run({ size, unit, speed, rate, loss }, lang = "en") {
    const bytes = Number(size) * SIZE[unit], keep = 1 - Number(loss) / 100, perSecond = Number(speed) * SPEED[rate] * keep;
    if (!(bytes > 0 && bytes < 1e24 && speed > 0 && perSecond < 1e24)) throw fail("Type a size and a speed greater than 0.", "Escribe un tamaño y una velocidad mayores que 0.");
    if (!(keep > 0 && keep <= 1)) throw fail("The loss has to be between 0 and 99%.", "La pérdida tiene que estar entre 0 y 99 %.");
    const number = (n) => new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(n);
    return [
      { label: { en: "Time", es: "Tiempo" }, value: time(bytes / perSecond, lang) },
      { label: { en: "Real speed", es: "Velocidad real" }, value: `${number(perSecond / 125e3)} Mbit/s = ${number(perSecond / 1e6)} MB/s` },
      { label: { en: "At other speeds", es: "A otras velocidades" }, value: COMMON.map(([name, mbit]) => `${name.padEnd(12)}${time(bytes / (mbit * 125e3 * keep), lang)}`).join("\n") },
    ];
  },
};
