import { readDecimal, writeDecimal } from "./decimals.js";

const HUNDRED = 100n;
const ALL_DECIMALS = 20; // More than anyone types, so that the numbers in the questions are the ones typed.

const add = (a, b) => ({ top: a.top * b.bottom + b.top * a.bottom, bottom: a.bottom * b.bottom });
const negate = ({ top, bottom }) => ({ top: -top, bottom });
const multiply = (a, b) => ({ top: a.top * b.top, bottom: a.bottom * b.bottom });
const divide = (a, b) => ({ top: a.top * b.bottom, bottom: a.bottom * b.top });
const absolute = ({ top, bottom }) => ({ top: top < 0n ? -top : top, bottom });
const isPositive = ({ top }) => top > 0n;

const ONE = { top: 1n, bottom: 1n };
const shareOf = ({ top, bottom }) => ({ top, bottom: bottom * HUNDRED });
const inPercent = ({ top, bottom }) => ({ top: top * HUNDRED, bottom });

// Each question, with the numbers as `x` and `y`, and what answers it. An answer without a number says why.
const QUESTIONS = [
  {
    label: ({ x, y }) => ({ en: `${x}% of ${y}`, es: `El ${x}\u00a0% de ${y}` }),
    answer: (x, y) => ({ number: multiply(shareOf(x), y) }),
  },
  {
    label: ({ x, y }) => ({ en: `${y} plus ${x}%`, es: `${y} más un ${x}\u00a0%` }),
    answer: (x, y) => ({ number: multiply(y, add(ONE, shareOf(x))) }),
  },
  {
    label: ({ x, y }) => ({ en: `${y} minus ${x}%`, es: `${y} menos un ${x}\u00a0%` }),
    answer: (x, y) => ({ number: multiply(y, add(ONE, negate(shareOf(x)))) }),
  },
  {
    label: ({ x, y }) => ({ en: `What percentage of ${y} is ${x}`, es: `Qué porcentaje de ${y} es ${x}` }),
    answer(x, y) {
      if (y.top === 0n) return { reason: { en: "0 has no percentages", es: "0 no tiene porcentajes" } };
      return { number: inPercent(divide(x, y)), isPercent: true };
    },
  },
  {
    label: ({ x, y }) => ({ en: `Change from ${x} to ${y}`, es: `Cambio de ${x} a ${y}` }),
    answer(x, y) {
      if (x.top === 0n)
        return { reason: { en: "Nothing grows from 0 by a percentage", es: "Desde 0 no hay porcentaje" } };
      // From -50 to 20 is a rise, although dividing by -50 would say the opposite.
      return { number: inPercent(divide(add(y, negate(x)), absolute(x))), isPercent: true, hasSign: true };
    },
  },
  {
    label: ({ x, y }) => ({
      en: `Price before a ${x}% discount, if now it is ${y}`,
      es: `Precio antes de rebajarlo un ${x}\u00a0%, si ahora es ${y}`,
    }),
    answer(x, y) {
      const rest = add(ONE, negate(shareOf(x)));
      if (!isPositive(rest))
        return { reason: { en: "Such a discount leaves nothing", es: "Con ese descuento no queda nada" } };
      return { number: divide(y, rest) };
    },
  },
  {
    label: ({ x, y }) => ({
      en: `Price without VAT, if ${y} includes ${x}%`,
      es: `Precio sin IVA, si ${y} incluye un ${x}\u00a0%`,
    }),
    answer: (x, y) => withoutTax(x, y, (net) => net),
  },
  {
    label: ({ x, y }) => ({ en: `The VAT in ${y}, at ${x}%`, es: `El IVA que hay en ${y}, al ${x}\u00a0%` }),
    answer: (x, y) => withoutTax(x, y, (net) => add(y, negate(net))),
  },
];

function withoutTax(rate, total, pick) {
  const share = add(ONE, shareOf(rate));
  if (!isPositive(share)) return { reason: { en: "There is no such rate", es: "Ese tipo no existe" } };
  return { number: pick(divide(total, share)) };
}

function writeAnswer({ number, reason, isPercent, hasSign }, places, mark, lang) {
  if (reason) return { value: reason[lang] };
  const { text, isExact } = writeDecimal(number, places, mark);
  const sign = hasSign && !/^(-|0$)/.test(text) ? "+" : "";
  const unit = { en: "%", es: " %" }[lang];
  const value = sign + text + (isPercent ? unit : "");
  return { value, show: isExact ? undefined : `≈ ${value}` };
}

export default {
  name: { en: "Percentages", es: "Porcentajes" },
  about: {
    en: "Type two numbers to see all their percentages: discounts, increases and prices without VAT",
    es: "Escribe dos números y mira todos sus porcentajes: descuentos, subidas y precios sin IVA",
  },
  category: "numbers",
  fields: [
    {
      id: "x",
      type: "text",
      inputMode: "decimal",
      label: { en: "Percentage, or first number", es: "Porcentaje o primer número" },
      example: "15",
    },
    {
      id: "y",
      type: "text",
      inputMode: "decimal",
      label: { en: "Amount, or second number", es: "Cantidad o segundo número" },
      example: "80",
    },
    {
      id: "places",
      type: "select",
      label: { en: "Round to", es: "Redondear a" },
      value: "2",
      options: {
        0: { en: "Whole numbers", es: "Números enteros" },
        2: { en: "2 decimals", es: "2 decimales" },
        4: { en: "4 decimals", es: "4 decimales" },
        10: { en: "10 decimals", es: "10 decimales" },
      },
    },
  ],

  run({ x, y, places }, lang) {
    // Someone who has written only one of them is still writing.
    if (!x.trim() || !y.trim()) return [];
    const [first, second] = [x, y].map((text) => readDecimal(text, lang));
    const mark = first.mark || second.mark || { en: ".", es: "," }[lang];
    const [xText, yText] = [first, second].map((number) => writeDecimal(number, ALL_DECIMALS, mark).text);
    return QUESTIONS.map(({ label, answer }) => ({
      label: label({ x: xText, y: yText }),
      ...writeAnswer(answer(first, second), Number(places), mark, lang),
    }));
  },
};
