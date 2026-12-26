// Chooses some ranges of mobiles and landlines of each country, and how their numbers are written.
import { maskAbroad } from "../../tools/phone-masks.js";
import { RESERVED } from "../../tools/phone-reserved.js";
import { ANY, overlap, shapesOf } from "./digits.js";
import { LONGEST, write } from "./format.js";

const PERSONAL = ["mobile", "fixedLine"];
const MOST_MASKS = 4;
const TRIES = 3; // Digits to try of each set.

const countFree = (shape) => shape.filter((digits) => digits === ANY).length;

// Fixes one digit where the shape does not take them all: 6[0-2]\d gives 60# and 61#, among others.
function fixSets(shape) {
  const choices = Array.from({ length: TRIES }, (none, turn) =>
    shape.map((digits) => (digits === ANY ? ANY : digits[(turn * 3) % digits.length])),
  );
  return [...new Map(choices.map((choice) => [choice.join(), choice])).values()];
}

// Whether the numbers of a shape are free of any other kind, such as those that cost money.
function isOnlyOfItsKind(shape, others) {
  const shared = others.map((shapes) => overlap(shape, shapes));
  if (shared.includes("all")) return "no";
  return shared.includes("some") ? "partly" : "yes";
}

// Fixes more digits, from the left, until all the numbers are of one kind and written in the same way.
function settle(shape, others, main) {
  const isAlone = isOnlyOfItsKind(shape, others);
  const written = isAlone === "yes" ? write(shape, main) : undefined;
  if (written) return { shape, ...written };
  const place = shape.indexOf(ANY);
  if (isAlone === "no" || place < 0) return undefined;
  for (const digit of ANY) {
    const settled = settle(shape.with(place, digit), others, main);
    if (settled) return settled;
  }
}

// Has the bar only when the page could not work out the second part.
function joinMask({ local, abroad }, trunk) {
  const spaced = abroad.replace(/[^\d#]+/g, " ").trim();
  return maskAbroad(local, trunk) === spaced ? local : `${local}|${spaced}`;
}

// The range of the example of libphonenumber goes first. Then, the largest ones that start in another way.
function pickSome(settled, example) {
  const hasExample = ({ shape }) => shape.every((digits, place) => digits.includes(example[place]));
  const sorted = settled.toSorted((a, b) => hasExample(b) - hasExample(a) || countFree(b.shape) - countFree(a.shape));
  const byStart = new Map();
  for (const range of sorted) {
    const start = range.shape.slice(0, 2).join();
    if (!byStart.has(start)) byStart.set(start, range);
  }
  return [...byStart.values()].slice(0, MOST_MASKS);
}

// The ranges of a kind of number. `isShared` also takes those that could be of the other kind, mobile or landline.
function masksOf(territory, name, main, isShared = false) {
  const kind = territory.kinds[name];
  if (!kind) return [];
  const { length } = kind.example;
  const others = Object.entries(territory.kinds).filter(
    ([other, { pattern }]) => pattern !== kind.pattern && !(isShared && PERSONAL.includes(other)),
  );
  const shapesOfOthers = others.map(([, { pattern }]) => shapesOf(pattern, LONGEST));
  const shapes = shapesOf(kind.pattern, length).filter((shape) => shape.length === length);
  const settled = shapes.flatMap(fixSets).flatMap((shape) => settle(shape, shapesOfOthers, main) ?? []);
  return pickSome(settled, kind.example).map((written) => joinMask(written, main.prefix ?? ""));
}

export function mainOf(territories, code) {
  const sharing = territories.filter((other) => other.code === code);
  return sharing.find(({ isMain }) => isMain) ?? sharing[0];
}

// `landline` is null where a number does not say whether it is a mobile.
export function numberingOf(territory, territories) {
  const main = mainOf(territories, territory.code);
  const { id, code, kinds } = territory;
  const country = { id, code, trunk: main.prefix ?? "", isMain: main === territory };
  if (Object.hasOwn(RESERVED, id)) return { ...country, mobile: [], landline: [] };
  const mobile = masksOf(territory, "mobile", main);
  const landline = masksOf(territory, "fixedLine", main);
  const isEachApart = PERSONAL.every((name) => !kinds[name] || { mobile, fixedLine: landline }[name].length > 0);
  if (isEachApart && kinds.mobile?.pattern !== kinds.fixedLine?.pattern) return { ...country, mobile, landline };
  return { ...country, mobile: masksOf(territory, "mobile", main, true), landline: null };
}
