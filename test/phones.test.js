// The numbers of every country, against the data of libphonenumber that they come from.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { phones } from "../tools/index.js";
import { fillMask, maskAbroad, maskAtHome } from "../tools/phone-masks.js";
import { CALLING_CODES, hasBothKinds, PHONE_COUNTRIES, planOf } from "../tools/phone-plans.js";
import { RESERVED } from "../tools/phone-reserved.js";
import { write } from "../scripts/phones/format.js";
import { mainOf } from "../scripts/phones/masks.js";
import { writeNumbering } from "../scripts/phones/numbering.js";
import { repeatableRandom } from "./helpers.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const source = JSON.parse(read("../scripts/phones/source.json"));
const territories = Object.fromEntries(source.territories.map((territory) => [territory.id, territory]));

const FOLDER = "../tools/vendor/libphonenumber";
const PER_COUNTRY = 300;
const PER_MASK = 25;
const KINDS = { mobile: ["mobile"], landline: ["fixedLine"], any: ["mobile", "fixedLine"] };

const lines = (country, kind, format, count) =>
  phones.run({ country, kind, format, count: String(count) })[0].value.split("\n");
const isWhole = (pattern, number) => new RegExp(`^(?:${pattern})$`).test(number);
const kindsOf = (country) => (hasBothKinds(country) ? ["mobile", "landline"] : ["mobile"]);
const digitsOf = (text) => text.replace(/\D/g, "");

// What libphonenumber does with one number, step by step. The script does it with whole ranges.
function formatOne(number, main, isAbroad) {
  const formats = main.formats.filter(({ abroad }) => !isAbroad || abroad !== "NA");
  const format = formats.find(
    ({ pattern, start }) => isWhole(pattern, number) && (!start || new RegExp(`^(?:${start})`).test(number)),
  );
  if (!format) return number;
  const rule = format.rule ?? main.rule;
  let text = isAbroad ? (format.abroad ?? format.local) : format.local;
  if (rule && !isAbroad) {
    text = text.replace(/\$\d/, (group) => rule.replace("$NP", main.prefix).replace("$FG", group));
  }
  return number.replace(new RegExp(`^${format.pattern}$`), text);
}

const withSpaces = (text) => text.replace(/[^\d]+/g, " ").trim();

test("phones: the data is what the script makes from libphonenumber, with its license", () => {
  assert.ok(read(`${FOLDER}/numbering.js`) === writeNumbering(source));
  assert.match(read(`${FOLDER}/LICENSE`), /Apache License\s+Version 2\.0/);
  assert.ok(existsSync(new URL(`${FOLDER}/LICENSE`, import.meta.url)));
});

test("phones: has every country with a calling code", () => {
  assert.equal(PHONE_COUNTRIES.length, 245);
  assert.deepEqual(PHONE_COUNTRIES.toSorted(), Object.keys(territories).toSorted());
  for (const country of PHONE_COUNTRIES) assert.equal(CALLING_CODES[country], territories[country].code);
});

// libphonenumber refuses some of those kept for fiction, because nobody has them.
test("phones: every number is valid in its country, and never one that costs money", () => {
  for (const country of PHONE_COUNTRIES) {
    const { code, kinds } = territories[country];
    for (const kind of kindsOf(country)) {
      const { total } = planOf(country, kind);
      const numbers = lines(country, kind, "e164", Math.min(PER_COUNTRY, total));
      assert.equal(new Set(numbers).size, numbers.length);
      const own = hasBothKinds(country) ? KINDS[kind] : KINDS.any;
      const others = Object.keys(kinds).filter((name) => !KINDS.any.includes(name));
      for (const number of numbers) {
        assert.ok(number.startsWith(`+${code}`), number);
        const national = number.slice(code.length + 1);
        const isValid = own.some((name) => kinds[name] && isWhole(kinds[name].pattern, national));
        assert.ok(isValid || Object.hasOwn(RESERVED, country), `${country} ${kind} ${number}`);
        const other = others.find((name) => isWhole(kinds[name].pattern, national));
        assert.equal(other, undefined, `${country} ${number}`);
      }
    }
  }
});

test("phones: every number is written as libphonenumber does, here and abroad", () => {
  for (const country of PHONE_COUNTRIES) {
    const main = mainOf(source.territories, territories[country].code);
    for (const kind of kindsOf(country)) {
      const { masks, trunk } = planOf(country, kind);
      for (const mask of masks) {
        for (let seed = 1; seed <= PER_MASK; seed++) {
          const [here, there] = [repeatableRandom(seed), repeatableRandom(seed)];
          const abroad = fillMask(maskAbroad(mask, trunk), () => here(10));
          const local = fillMask(maskAtHome(mask), () => there(10));
          const number = digitsOf(abroad);
          assert.equal(abroad, withSpaces(formatOne(number, main, true)), `${country} ${mask}`);
          assert.equal(local, formatOne(number, main, false), `${country} ${mask}`);
        }
      }
    }
  }
});

test("phones: writes the examples of libphonenumber as it does", () => {
  for (const { id, code, kinds } of source.territories) {
    const main = mainOf(source.territories, code);
    for (const { example } of [kinds.mobile, kinds.fixedLine].filter(Boolean)) {
      const written = write([...example], main);
      const expected = { local: formatOne(example, main, false), abroad: formatOne(example, main, true) };
      assert.deepEqual(written, expected, id);
    }
  }
  const main = territories.ES;
  assert.deepEqual(write([..."612345678"], main), { local: "612 34 56 78", abroad: "612 34 56 78" });
  assert.equal(write([..."7400123456"], territories.GB).local, "07400 123456");
  assert.equal(write([..."91123456789"], territories.AR).local, "011 15-2345-6789");
});

test("phones: only the numbers kept for fiction where there are some", () => {
  const ranges = {
    US: /^\+1\d{3}55501\d\d$/,
    CA: /^\+1\d{3}55501\d\d$/,
    PR: /^\+1(787|939)55501\d\d$/,
    GB: /^\+44(7700900|2079460)\d{3}$/,
    FR: /^\+33(63998|19900|26191|35301|46571|53649)\d{4}$/,
    DE: /^\+49(17139200\d\d|17604069\d{3}|3023125\d{3}|6990009\d{3}|4066969\d{3}|2214710\d{3}|8999998\d{3})$/,
    IE: /^\+353(890110\d{3}|2091\d{5})$/,
  };
  assert.deepEqual(Object.keys(RESERVED).toSorted(), Object.keys(ranges).toSorted());
  for (const [country, range] of Object.entries(ranges)) {
    for (const kind of kindsOf(country)) {
      for (const number of lines(country, kind, "e164", 200)) assert.match(number, range);
    }
  }
  assert.throws(() => lines("DE", "mobile", "e164", 201), /only keeps 200/);
});

test("phones: says whether somebody could have them", () => {
  const labelOf = (country) => phones.run({ country, kind: "mobile", format: "e164", count: "1" })[0].label;
  for (const country of PHONE_COUNTRIES) {
    const { en, es } = labelOf(country);
    const isReserved = Object.hasOwn(RESERVED, country);
    assert.equal(/nobody has them/.test(en), isReserved, country);
    assert.equal(/no son de nadie/.test(es), isReserved, country);
    assert.equal(/could be someone's, do not call them or send them messages/.test(en), !isReserved, country);
    assert.equal(/podrían ser de alguien, no llames ni les envíes mensajes/.test(es), !isReserved, country);
  }
});

test("phones: writes them as people do in some countries", () => {
  const one = (country, kind, format) => lines(country, kind, format, 1)[0];
  assert.match(one("US", "mobile", "local"), /^\(\d{3}\) 555-01\d\d$/);
  assert.match(one("US", "mobile", "spaced"), /^\+1 \d{3} 555 01\d\d$/);
  assert.match(one("GB", "mobile", "local"), /^07700 900\d{3}$/);
  assert.match(one("GB", "landline", "spaced"), /^\+44 20 7946 0\d{3}$/);
  assert.match(one("FR", "mobile", "local"), /^06 39 98 \d\d \d\d$/);
  assert.match(one("ES", "mobile", "spaced"), /^\+34 [67]\d\d \d\d \d\d \d\d$/);
  assert.match(one("IT", "landline", "spaced"), /^\+39 0/);
  assert.match(one("RU", "mobile", "local"), /^8 \(9\d\d\) \d{3}-\d\d-\d\d$/);
  assert.match(one("AR", "mobile", "local"), /^0\d+ 15-/);
  assert.match(one("AR", "mobile", "spaced"), /^\+54 9 /);
});
