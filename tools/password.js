import { fail } from "./fail.js";

const SETS = { lower: "abcdefghijklmnopqrstuvwxyz", upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", digits: "0123456789", symbols: "!#$%&()*+,-./:;<=>?@[]^_{|}~" };
const ALIKE = /[Il1|O0o]/g;

// A fair number below the limit: values that would favour the first ones are drawn again.
function below(limit) {
  const top = 2 ** 32 - (2 ** 32 % limit), value = new Uint32Array(1);
  do crypto.getRandomValues(value); while (value[0] >= top);
  return value[0] % limit;
}

function log2(big) {
  const bits = big.toString(2), shift = Math.max(0, bits.length - 53);
  return Math.log2(Number(big >> BigInt(shift))) + shift;
}

// How many passwords contain every kind of character: all of them, less those that miss one kind, plus those that miss two...
function combinations(sizes, length) {
  let total = 0n;
  for (let missing = 0; missing < 2 ** sizes.length; missing++) {
    const kept = sizes.filter((_, i) => !(missing & (1 << i)));
    const ways = BigInt(kept.reduce((a, b) => a + b, 0)) ** BigInt(length);
    total += (sizes.length - kept.length) % 2 ? -ways : ways;
  }
  return total;
}

export default {
  name: { en: "Password generator", es: "Generar contraseñas" },
  about: { en: "Create strong random passwords and see their strength", es: "Crea contraseñas aleatorias y seguras, y mira su fortaleza" },
  category: "security",
  again: true,
  fields: [
    { id: "length", type: "number", label: { en: "Length", es: "Longitud" }, value: "20", min: 4, max: 256, step: 1 },
    { id: "count", type: "number", label: { en: "How many", es: "Cuántas" }, value: "1", min: 1, max: 100, step: 1 },
    { id: "lower", type: "checkbox", label: { en: "Lowercase letters", es: "Minúsculas" }, value: true },
    { id: "upper", type: "checkbox", label: { en: "Uppercase letters", es: "Mayúsculas" }, value: true },
    { id: "digits", type: "checkbox", label: { en: "Digits", es: "Números" }, value: true },
    { id: "symbols", type: "checkbox", label: { en: "Symbols", es: "Símbolos" }, value: true },
    { id: "clear", type: "checkbox", label: { en: "Leave out characters that look alike (I l 1 | O 0 o)", es: "Sin caracteres que se confunden (I l 1 | O 0 o)" } },
  ],
  run(values, lang) {
    const length = Number(values.length), count = Number(values.count);
    if (!Number.isInteger(length) || length < 4 || length > 256) throw fail("Choose a length from 4 to 256.", "Elige una longitud entre 4 y 256.");
    if (!Number.isInteger(count) || count < 1 || count > 100) throw fail("Create from 1 to 100 passwords.", "Crea entre 1 y 100 contraseñas.");
    const sets = Object.keys(SETS).filter((id) => values[id]).map((id) => (values.clear ? SETS[id].replace(ALIKE, "") : SETS[id]));
    if (!sets.length) throw fail("Choose at least one kind of character.", "Elige al menos un tipo de carácter.");
    const all = sets.join("");
    const create = () => {
      // Drawing the whole password again when a kind is missing keeps every valid one equally likely.
      for (;;) {
        const password = Array.from({ length }, () => all[below(all.length)]).join("");
        if (sets.every((set) => [...password].some((c) => set.includes(c)))) return password;
      }
    };
    const bits = Math.floor(log2(combinations(sets.map((s) => s.length), length)));
    const level = bits < 50 ? { en: "weak", es: "débil" } : bits < 75 ? { en: "fair", es: "aceptable" } : { en: "strong", es: "fuerte" };
    return [
      { label: count === 1 ? { en: "Password", es: "Contraseña" } : { en: "Passwords", es: "Contraseñas" }, value: Array.from({ length: count }, create).join("\n") },
      { label: { en: "Strength", es: "Fortaleza" }, value: `${bits} bits: ${level[lang]}` },
    ];
  },
};
