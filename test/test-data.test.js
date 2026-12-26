import test from "node:test";
import assert from "node:assert/strict";

import {
  addresses,
  emails,
  iban,
  names,
  passphrase,
  people,
  phones,
  randomDates,
  spanishIdCheck,
  testCards,
} from "../tools/index.js";

import { ibanCheck, spanishCheck } from "../tools/iban.js";
import { below, distinct } from "../tools/random.js";
import { parseCsv } from "../tools/csv-parse.js";
import english from "../tools/words-en.js";
import spanish from "../tools/words-es.js";

const lines = (text) => text.split("\n");
const unique = (list) => assert.equal(new Set(list).size, list.length);

test("draws numbers without favouring any", () => {
  const counts = Array(7).fill(0);
  for (let i = 0; i < 70000; i++) counts[below(7)]++;
  // 10,000 expected of each. A fair draw stays within 10 standard deviations (930).
  for (const n of counts) assert.ok(Math.abs(n - 10000) < 930, counts.join());
  let turn = 0;
  assert.deepEqual(
    distinct(3, (again) => (turn++ < 4 ? "a" : `b${again}`)),
    ["a", "b3", "b0"],
  );
});

test("IBAN: agrees with the published examples", () => {
  assert.equal(ibanCheck("ES", "21000418450200051332"), "91");
  assert.equal(spanishCheck("21000418", "0200051332"), "45");
  assert.equal(ibanCheck("DE", "370400440532013000"), "89");
  assert.equal(ibanCheck("GB", "WEST12345698765432"), "82");
  assert.equal(ibanCheck("FR", "20041010050500013M02606"), "14");
});

test("IBAN: creates valid ones at a bank that does not exist", () => {
  const valid = (id) =>
    BigInt((id.slice(4) + id.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55)) % 97n === 1n;
  for (const [country, shape] of [
    ["ES", /^ES\d{2}0000\d{16}$/],
    ["DE", /^DE\d{2}00000000\d{10}$/],
  ]) {
    const list = lines(iban.run({ country, count: "1000", spaces: false }));
    unique(list);
    for (const id of list) {
      assert.match(id, shape);
      assert.ok(valid(id), id);
    }
  }
  assert.match(iban.run({ country: "ES", count: "1", spaces: true }), /^ES\d\d( \d{4}){5}$/);
});

test("phones: only in the ranges kept for fiction", () => {
  const ranges = {
    us: /^\+1\d{3}55501\d\d$/,
    gb: /^\+447700900\d{3}$/,
    london: /^\+442079460\d{3}$/,
    fr: /^\+3363998\d{4}$/,
    paris: /^\+3319900\d{4}$/,
  };
  for (const [country, range] of Object.entries(ranges)) {
    const list = lines(phones.run({ country, format: "e164", count: "500" }));
    unique(list);
    assert.equal(list.length, 500);
    for (const number of list) assert.match(number, range);
  }
  const one = (country, format) => phones.run({ country, format, count: "1" });
  assert.match(one("us", "local"), /^\(\d{3}\) 555-01\d\d$/);
  assert.match(one("gb", "local"), /^07700 900\d{3}$/);
  assert.match(one("london", "spaced"), /^\+44 20 7946 0\d{3}$/);
  assert.match(one("fr", "local"), /^06 39 98 \d\d \d\d$/);
});

test("cards: public numbers that pass the Luhn check, with a future date", () => {
  const passesLuhn = (number) => {
    const digits = [...number].reverse().map(Number);
    const doubled = digits.map((digit, i) => (i % 2 ? digit * 2 : digit));
    return doubled.reduce((sum, digit) => sum + (digit > 9 ? digit - 9 : digit), 0) % 10 === 0;
  };
  for (const kind of Object.keys(testCards.fields[0].options)) {
    for (const card of JSON.parse(testCards.run({ kind, format: "json", count: "50" }))) {
      assert.ok(passesLuhn(card.number), card.number);
      assert.match(card.cvc, card.brand === "American Express" ? /^\d{4}$/ : /^\d{3}$/);
      const [month, year] = card.expiry.split("/").map(Number);
      assert.ok(month >= 1 && month <= 12 && 2000 + year > new Date().getUTCFullYear());
    }
  }
  assert.match(
    testCards.run({ kind: "visa", format: "csv", count: "1" }),
    /^brand,number,expiry,cvc\nVisa,4\d{15},\d\d\/\d\d,\d{3}$/,
  );
  assert.deepEqual(
    testCards.run({ kind: "amex", format: "number", count: "1" }).map((p) => p.label.en),
    ["Number", "Date", "Security code"],
  );
  assert.equal(lines(testCards.run({ kind: "any", format: "number", count: "5" })[0].value).length, 5);
});

test("names: in the language of the page unless you choose", () => {
  const make = (language, part, lang, count = "1000") => lines(names.run({ language, part, count }, lang));
  unique(make("auto", "full", "en"));
  // Two surnames in Spain.
  for (const name of make("auto", "full", "es")) assert.match(name, /^\p{L}+ \p{L}+ \p{L}+$/u);
  for (const name of make("en", "order", "es")) assert.match(name, /^[A-Za-z']+, [A-Z][a-z]+$/);
  for (const name of make("es", "first", "en")) assert.match(name, /^\p{Lu}\p{Ll}+$/u);
  assert.equal(make("es", "last", "en")[0].split(" ").length, 2);
});

test("emails: all different, only at reserved domains", () => {
  const make = (domain, language = "es") => lines(emails.run({ domain, language, count: "1000" }, "en"));
  for (const language of ["es", "en"]) {
    const list = make("any", language);
    unique(list);
    assert.equal(list.length, 1000);
    for (const email of list) assert.match(email, /^[a-z]+[._]?[a-z]+\d*@example\.(com|org|net)$/);
  }
  assert.match(make("mail.test")[0], /@mail\.test$/);
  assert.doesNotMatch(make("none").join(""), /@/);
});

test("people: the fields go together", () => {
  const plain = (s) =>
    s
      .normalize("NFD")
      .replace(/[^a-z]/gi, "")
      .toLowerCase();
  for (const [language, last] of [
    ["es", "dni"],
    ["en", "phone"],
  ]) {
    const list = JSON.parse(people.run({ language, format: "json", count: "1000" }, "en"));
    for (const key of ["email", "username", last]) unique(list.map((p) => p[key]));
    for (const p of list) {
      assert.ok(
        p.username.startsWith(plain(p.first_name)[0]) && p.username.includes(plain(p.last_name.split(" ")[0])),
        p.username,
      );
      assert.match(p.email, new RegExp(`^${p.username.replace(".", "\\.")}@example\\.(com|org|net)$`));
      const age = (Date.now() - Date.parse(p.birth_date)) / 31557600000;
      assert.ok(age > 17.99 && age < 80.1, p.birth_date);
      if (language === "es") assert.match(spanishIdCheck.run({ text: p.dni }, "en"), /: valid DNI$/);
      else assert.match(p.phone, /^\+1\d{3}55501\d\d$/);
      assert.equal(p.country, language === "es" ? "ES" : "US");
      if (p.city === "Madrid") assert.match(p.postcode, /^280\d\d$/);
      assert.match(p.postcode, /^\d{5}$/);
    }
  }
  const rows = parseCsv(people.run({ language: "es", format: "csv", count: "200" }, "en"), ",");
  assert.equal(rows.length, 201);
  for (const { cells } of rows) assert.equal(cells.length, 11);
});

test("addresses: one line, CSV or JSON", () => {
  const make = (language, format) => addresses.run({ language, format, count: "300" }, "en");
  for (const line of lines(make("es", "line"))) assert.match(line, /^.+ \d+(, \d\.º [A-D])?, \d{5} \p{Lu}.+$/u);
  for (const line of lines(make("auto", "line"))) assert.match(line, /^\d+ .+, [A-Z]{2} \d{5}$/);
  assert.equal(JSON.parse(make("en", "json")).length, 300);
  for (const { cells } of parseCsv(make("es", "csv"), ",")) assert.equal(cells.length, 5);
});

test("dates: inside the range, both ends included", () => {
  const make = (values) =>
    lines(
      randomDates.run({ from: "2024-02-28", to: "2024-03-01", format: "date", sort: false, count: "1000", ...values }),
    );
  assert.deepEqual([...new Set(make())].sort(), ["2024-02-28", "2024-02-29", "2024-03-01"]);
  const sorted = make({ sort: true });
  assert.deepEqual(sorted, [...sorted].sort());
  assert.match(make({ format: "datetime" })[0], /^2024-0[23]-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.match(make({ format: "sql" })[0], /^2024-0[23]-\d\d \d\d:\d\d:\d\d$/);
  assert.match(make({ format: "day", from: "2024-03-01" })[0], /^01\/03\/2024$/);
  assert.match(make({ format: "month", from: "2024-03-01" })[0], /^03\/01\/2024$/);
  for (const n of make({ format: "unix" })) assert.ok(n >= 1709078400 && n < 1709337600);
  assert.throws(() => make({ to: "2024-01-01" }), /after the second/);
  assert.throws(() => make({ from: "" }), /both dates/);
});

test("passphrase: words from the list, and its strength", () => {
  const lists = { en: english, es: spanish };
  for (const list of Object.values(lists)) {
    assert.equal(list.length, 2048);
    unique(list);
    for (const w of list) assert.match(w, /^[a-z]{3,8}$/);
  }
  const make = (values, lang = "en") =>
    passphrase.run(
      { length: "7", count: "1", language: "auto", separator: "-", capitals: false, number: false, ...values },
      lang,
    );
  const [{ value }, { value: strength }] = make({}, "es");
  assert.equal(value.split("-").length, 7);
  for (const w of value.split("-")) assert.ok(lists.es.includes(w));
  assert.equal(strength, "77 bits: fuerte");
  const [many, weaker] = make({ length: "4", count: "20", separator: " ", capitals: true, number: true });
  for (const line of lines(many.value)) assert.match(line, /^([A-Z][a-z]+ ){3}[A-Z][a-z]+\d$/);
  assert.equal(weaker.value, "47 bits: weak");
  assert.throws(() => make({ length: "2" }), /3 to 20/);
});
