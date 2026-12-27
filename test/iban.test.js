import test from "node:test";
import assert from "node:assert/strict";

import help from "../tools/help.js";
import { iban } from "../tools/index.js";
import { ACCOUNTS, RANDOM_CHECK } from "../tools/iban-accounts.js";
import { COMPLETE, ibanCheck } from "../tools/iban-checks.js";
import REGISTRY from "./iban-registry.js";

const PER_COUNTRY = 200;
const CHARACTERS = { n: "[0-9]", a: "[A-Z]", c: "[A-Z0-9]" };

const create = (country, count, spaces = false) => iban.run({ country, count: String(count), spaces }).split("\n");

// "4n16c" as an expression.
const patternOf = (structure) =>
  new RegExp(`^${structure.replace(/(\d+)([nac])/g, (part, length, kind) => `${CHARACTERS[kind]}{${length}}`)}$`);

function isValid(id) {
  const digits = (id.slice(4) + id.slice(0, 4)).replace(/[A-Z]/g, (letter) => letter.charCodeAt(0) - 55);
  return BigInt(digits) % 97n === 1n;
}

// Where the check digits of the country are, as places of the account.
const checkPlaces = (country) => {
  const mask = ACCOUNTS[country].replace(/\{(\d+)\}/g, (all, length) => "#".repeat(Number(length)));
  return [...mask].flatMap((mark, place) => (mark === "?" ? [place] : []));
};

const hideChecks = (country, account) => {
  const places = checkPlaces(country);
  return [...account].map((mark, place) => (places.includes(place) ? "?" : mark)).join("");
};

test("IBAN: agrees with the examples of the registry", () => {
  for (const [country, [, example]] of Object.entries(REGISTRY)) {
    assert.equal(ibanCheck(country, example.slice(4)), example.slice(2, 4), country);
  }
});

test("IBAN: the check digits of each country agree with its example in the registry", () => {
  for (const country of Object.keys(COMPLETE)) {
    // In the key of France the letter M counts as 4. The accounts made here only have digits.
    const account = REGISTRY[country][1].slice(4).replace(/(?<=\d)M(?=\d)/, "4");
    const hidden = hideChecks(country, account);
    assert.notEqual(hidden, account, country);
    assert.equal(COMPLETE[country](hidden), account, country);
  }
});

test("IBAN: a country with check digits of its own always gets them", () => {
  const marked = Object.keys(ACCOUNTS).filter((country) => ACCOUNTS[country].includes("?"));
  assert.deepEqual(marked.toSorted(), Object.keys(COMPLETE).toSorted());
});

test("IBAN: creates valid ones, all different, as the registry says", () => {
  for (const country of Object.keys(ACCOUNTS)) {
    const pattern = patternOf(REGISTRY[country][0]);
    const list = create(country, PER_COUNTRY);
    assert.equal(new Set(list).size, PER_COUNTRY);
    for (const id of list) {
      const account = id.slice(4);
      assert.ok(id.startsWith(country));
      assert.match(account, pattern, country);
      assert.ok(isValid(id), id);
      if (COMPLETE[country]) assert.equal(COMPLETE[country](hideChecks(country, account)), account);
    }
  }
});

test("IBAN: has every country of the registry", () => {
  assert.deepEqual(Object.keys(ACCOUNTS).toSorted(), Object.keys(REGISTRY).toSorted());
  assert.ok(iban.about.en.includes(`${Object.keys(ACCOUNTS).length} countries`));
  assert.ok(iban.about.es.includes(`${Object.keys(ACCOUNTS).length} países`));
});

test("IBAN: says which check digits are not right", () => {
  const names = new Intl.DisplayNames("en", { type: "region" });
  for (const country of RANDOM_CHECK) assert.ok(help.iban.text.en.includes(names.of(country)), country);
});

test("IBAN: in Norway, right for the programs that check 0000 with modulus 10 and for those that use modulus 11", () => {
  const sumOf = (digits, weigh) => [...digits].reduce((sum, digit, place) => sum + weigh(Number(digit), place), 0);
  const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2, 1];
  const addDigits = (number) => (number > 9 ? number - 9 : number);
  for (const id of create("NO", 1000)) {
    const account = id.slice(4);
    assert.match(account, /^0000/);
    assert.equal(sumOf(account, (digit, place) => digit * WEIGHTS[place]) % 11, 0, id);
    assert.equal(sumOf(account, (digit, place) => (place % 2 ? addDigits(digit * 2) : digit)) % 10, 0, id);
  }
});

test("IBAN: in Iceland, without the number of a person", () => {
  for (const id of create("IS", 100)) assert.match(id, /0{10}$/);
});

test("IBAN: in Spain and Germany, at a bank that does not exist", () => {
  for (const id of create("ES", 1000)) assert.match(id, /^ES\d{2}0000\d{16}$/);
  for (const id of create("DE", 1000)) assert.match(id, /^DE\d{2}00000000\d{10}$/);
  assert.match(create("ES", 1, true)[0], /^ES\d\d( \d{4}){5}$/);
});
