import { fail } from "./fail.js";
import { same } from "./texts.js";

const SIZE = { kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
const SPEED = { "kbit/s": 125, "Mbit/s": 125e3, "Gbit/s": 125e6, "kB/s": 1e3, "MB/s": 1e6, "MiB/s": 1024 ** 2 };

const toOptions = (units) => Object.fromEntries(Object.keys(units).map((unit) => [unit, same(unit)]));

const COMMON = [
  ["4G", 30],
  ["100 Mbit/s", 100],
  ["5G", 300],
  ["600 Mbit/s", 600],
  ["1 Gbit/s", 1000],
  ["10 Gbit/s", 10000],
];

const TIMES = [
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

function writeTime(seconds, lang) {
  const write = (number, unit, decimals = 0) => {
    const options = { style: "unit", unit, unitDisplay: "long", maximumFractionDigits: decimals };
    return new Intl.NumberFormat(lang, options).format(number);
  };
  if (seconds < 1) return write(seconds * 1000, "millisecond", 1);
  if (seconds < 10) return write(seconds, "second", 1);
  let left = Math.round(seconds);
  const parts = [];
  for (const [unit, length] of TIMES) {
    const count = Math.floor(left / length);
    left -= count * length;
    if (count) parts.push(write(count, unit));
  }
  return parts.slice(0, 3).join(", ");
}

export default {
  name: { en: "Download time", es: "Tiempo de descarga" },
  about: {
    en: "How long a file takes to download or upload at a given speed",
    es: "Cuánto tarda en bajar o subir un archivo a una velocidad",
  },
  category: "web",
  fields: [
    {
      id: "size",
      type: "number",
      label: { en: "Size", es: "Tamaño" },
      value: "4.7",
      min: 0,
      step: "any",
    },
    {
      id: "unit",
      type: "select",
      label: { en: "Size unit", es: "Unidad del tamaño" },
      options: toOptions(SIZE),
      value: "GB",
    },
    {
      id: "speed",
      type: "number",
      label: { en: "Speed", es: "Velocidad" },
      value: "100",
      min: 0,
      step: "any",
    },
    {
      id: "rate",
      type: "select",
      label: { en: "Speed unit", es: "Unidad de la velocidad" },
      options: toOptions(SPEED),
      value: "Mbit/s",
    },
    {
      id: "loss",
      type: "number",
      label: { en: "Speed lost on the way (%)", es: "Velocidad que se pierde por el camino (%)" },
      value: "0",
      min: 0,
      max: 99,
      step: "any",
    },
  ],

  run({ size, unit, speed, rate, loss }, lang = "en") {
    const bytes = Number(size) * SIZE[unit];
    const keep = 1 - Number(loss) / 100;
    const perSecond = Number(speed) * SPEED[rate] * keep;
    if (!(bytes > 0 && bytes < 1e24 && speed > 0 && perSecond < 1e24)) {
      throw fail("Type a size and a speed greater than 0.", "Escribe un tamaño y una velocidad mayores que 0.");
    }
    if (!(keep > 0 && keep <= 1)) {
      throw fail("The loss has to be between 0 and 99%.", "La pérdida tiene que estar entre 0 y 99 %.");
    }
    const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
    const common = COMMON.map(([name, megabits]) => {
      const time = writeTime(bytes / (megabits * SPEED["Mbit/s"] * keep), lang);
      return name.padEnd(12) + time;
    });
    return [
      { label: { en: "Time", es: "Tiempo" }, value: writeTime(bytes / perSecond, lang) },
      {
        label: { en: "Real speed", es: "Velocidad real" },
        value: ["Mbit/s", "MB/s"].map((name) => `${format.format(perSecond / SPEED[name])} ${name}`).join(" = "),
      },
      { label: { en: "At other speeds", es: "A otras velocidades" }, value: common.join("\n") },
    ];
  },
};
