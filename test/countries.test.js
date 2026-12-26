import test from "node:test";
import assert from "node:assert/strict";

import { countryName, searchCountries, sortByName } from "../tools/countries.js";
import { CALLING_CODES, PHONE_COUNTRIES } from "../tools/phone-plans.js";

const search = (text, language = "en") => searchCountries(PHONE_COUNTRIES, text, language, CALLING_CODES);

test("countries: every one has a name in both languages", () => {
  for (const language of ["en", "es"]) {
    for (const country of PHONE_COUNTRIES) assert.notEqual(countryName(country, language), country);
  }
  assert.equal(countryName("ES", "es"), "España");
});

test("countries: finds one by its name in either language, with or without accents", () => {
  for (const text of ["Spain", "españa", "ESPANA", "espa", "  spain "]) assert.equal(search(text)[0], "ES", text);
  assert.equal(search("germany", "es")[0], "DE");
  assert.equal(search("alemania", "en")[0], "DE");
  assert.equal(search("cote d ivoire")[0], "CI");
  assert.equal(search("unidos", "es").includes("US"), true);
  assert.deepEqual(search("zzzz"), []);
});

test("countries: finds one by the other names that people write", () => {
  for (const [text, country] of [
    ["uk", "GB"],
    ["usa", "US"],
    ["eeuu", "US"],
    ["turkey", "TR"],
    ["holanda", "NL"],
  ]) {
    assert.ok(search(text).slice(0, 2).includes(country), text);
  }
});

test("countries: finds one by its code or its calling code", () => {
  assert.equal(search("es")[0], "ES");
  assert.equal(search("DE")[0], "DE");
  for (const text of ["34", "+34", "0034", "+ 34"]) assert.equal(search(text)[0], "ES", text);
  // The main country of a calling code goes before those that share it.
  assert.deepEqual(search("+44").toSorted(), ["GB", "GG", "IM", "JE"]);
  assert.equal(search("+44")[0], "GB");
  assert.equal(search("1")[0], "US");
  assert.equal(search("7")[0], "RU");
});

test("countries: goes in the order of the language", () => {
  const some = ["DE", "ES", "US", "AT"];
  assert.deepEqual(sortByName(some, "en"), ["AT", "DE", "ES", "US"]);
  assert.deepEqual(sortByName(some, "es"), ["DE", "AT", "ES", "US"]);
  assert.deepEqual(search("").toSorted(), PHONE_COUNTRIES.toSorted());
});
