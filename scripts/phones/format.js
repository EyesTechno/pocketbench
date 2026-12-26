// Writes the numbers of a shape as libphonenumber does, with # for the digits that can be any.
import { ANY, overlap, shapesOf } from "./digits.js";

export const LONGEST = 17; // Digits of a number, without its calling code.
const NOT_ABROAD = "NA";

const known = new Map();
function shapes(pattern) {
  if (!known.has(pattern)) known.set(pattern, shapesOf(pattern, LONGEST));
  return known.get(pattern);
}

export const maskOf = (shape) => shape.map((digits) => (digits === ANY ? "#" : digits)).join("");

// Whether the numbers of a shape use a format: "all", "none" or "some".
function match({ pattern, start }, shape) {
  const whole = overlap(shape, shapes(pattern));
  const first = start ? overlap(shape, shapes(start), { isStart: true }) : "all";
  if (whole === "none" || first === "none") return "none";
  return whole === "all" && first === "all" ? "all" : "some";
}

// The format of all the numbers of a shape: null if they have none, or undefined if it is not the same for all.
function choose(formats, shape) {
  for (const format of formats) {
    const matched = match(format, shape);
    if (matched === "all") return format;
    if (matched === "some") return undefined;
  }
  return null;
}

function apply(format, text, shape) {
  if (!format) return maskOf(shape);
  const sample = shape.map(([digit]) => digit).join("");
  const mask = maskOf(shape);
  const groups = sample.match(new RegExp(`^${format.pattern}$`)).slice(1);
  let start = 0;
  const parts = groups.map(({ length }) => {
    const part = mask.slice(start, start + length);
    start += length;
    return part;
  });
  return text.replace(/\$(\d)/g, (reference, number) => parts[number - 1]);
}

function withPrefix(text, rule, prefix = "") {
  if (!rule) return text;
  return text.replace(/\$\d/, (group) => rule.replace("$NP", prefix).replace("$FG", group));
}

// `main` is the territory whose formats use all those that share its calling code. Returns undefined if the numbers of
// this shape are not all written in the same way.
export function write(shape, main) {
  const here = choose(main.formats, shape);
  const there = choose(
    main.formats.filter(({ abroad }) => abroad !== NOT_ABROAD),
    shape,
  );
  if (here === undefined || there === undefined) return undefined;
  return {
    local: apply(here, here && withPrefix(here.local, here.rule ?? main.rule, main.prefix), shape),
    abroad: apply(there, there && (there.abroad ?? there.local), shape),
  };
}
