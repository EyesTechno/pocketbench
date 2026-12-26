// The addresses of every country, against the rules of libaddressinput that their formats come from.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { LEFT_OUT } from "../scripts/addresses/countries.js";
import { makeStreet, writeAddress, writeLine } from "../tools/address-lines.js";
import { ADDRESS_COUNTRIES, loadCountry } from "../tools/address-places.js";
import tool from "../tools/addresses.js";
import { parseCsv } from "../tools/csv-parse.js";
import { PHONE_COUNTRIES } from "../tools/phone-plans.js";
import { STREETS } from "../tools/street-names.js";
import { WITH_LATIN } from "../tools/vendor/geonames/index.js";

const RULES = JSON.parse(readFileSync(new URL("../scripts/addresses/rules.json", import.meta.url), "utf8"));
const places = new Map();
for (const country of ADDRESS_COUNTRIES) places.set(country, await loadCountry(country));

async function make(country, values) {
  const made = await tool.run({ country, script: "local", format: "line", count: "30", ...values });
  return typeof made === "string" ? made : made[0].value;
}

test("addresses: every country with telephones, except those without towns", () => {
  const without = PHONE_COUNTRIES.filter((country) => !places.has(country));
  for (const country of without) assert.ok(LEFT_OUT.includes(country) || ["AC", "TA"].includes(country), country);
  for (const country of LEFT_OUT) assert.ok(!places.has(country), country);
  assert.equal(new Set(ADDRESS_COUNTRIES).size, 243);
  assert.ok(existsSync(new URL("../tools/vendor/geonames/LICENSE", import.meta.url)));
});

test("addresses: the postcodes are like those of the country and of the region", () => {
  for (const [country, { towns }] of places) {
    const { zip, require, sub_keys: keys = "", sub_zips: starts = "" } = RULES[country];
    const startOf = new Map(keys.split("~").map((key, place) => [key, starts.split("~")[place]]));
    for (const { name, region, postcodes } of towns) {
      const where = `${country} ${name.local} ${postcodes}`;
      assert.ok(name.local && name.latin, where);
      if (require?.includes("Z")) assert.ok(postcodes.length, where);
      for (const code of postcodes) {
        assert.match(code, new RegExp(`^(?:${zip})$`), where);
        const start = startOf.get(region.local);
        if (start) assert.match(code, new RegExp(`^(?:${start})`), where);
      }
    }
  }
});

test("addresses: there are streets in the language of every town", () => {
  for (const [country, { language, latin, towns }] of places) {
    if (country === "JP") continue;
    for (const name of [language, latin ?? language, ...towns.map((town) => town.language ?? language)]) {
      assert.ok(STREETS[name], `${country} ${name}`);
    }
  }
  for (const [language, { write, names, latin = names, writeLatin = write }] of Object.entries(STREETS)) {
    assert.equal(latin.length, names.length, language);
    assert.equal(new Set(names).size, names.length, language);
    for (const line of [write, writeLatin]) assert.match(line, /^(?=.*\{n\})(?=.*\{street\})/, language);
  }
});

// Two commas together, a sign without its value, or a space in a wrong place.
const BROKEN = /[,،၊]\s*[,،၊]|\s[,،၊]|\s\s|^[\s,،/-]|[\s,،/-]$|\(\)|[{}]|undefined|null|\/ |\S- /;

test("addresses: nothing is left where a value is missing", () => {
  for (const [country, place] of places) {
    for (const script of WITH_LATIN.includes(country) ? ["local", "latin"] : ["local"]) {
      const isLatin = script === "latin";
      for (const { name, region, postcodes, language = isLatin ? place.latin : place.language } of place.towns) {
        const values = { city: name[script], region: region[script], postcode: postcodes[0] ?? "" };
        const line = writeAddress({ address: makeStreet(country, language, isLatin), ...values }, place, isLatin);
        assert.doesNotMatch(line, BROKEN, `${country}: ${line}`);
        if (isLatin) assert.doesNotMatch(line, /[^\p{Script=Latin}\P{L}]/u, `${country}: ${line}`);
      }
    }
  }
});

test("addresses: each country writes them its own way", () => {
  const write = (country, address, city, region, postcode, isLatin = false) =>
    writeAddress({ address, city, region, postcode }, places.get(country), isLatin);
  const lines = {
    "Example Street 1, 28013 Madrid": write("ES", "Example Street 1", "Madrid", "Madrid", "28013"),
    "Calle A 1, 28934 Móstoles (Madrid)": write("ES", "Calle A 1", "Móstoles", "Madrid", "28934"),
    "1 A Street, Boston, MA 02108": write("US", "1 A Street", "Boston", "MA", "02108"),
    "1 A Street, New York, NY 10001": write("US", "1 A Street", "New York", "NY", "10001"),
    "1 A Road, Leeds, LS1 1AA": write("GB", "1 A Road", "Leeds", "", "LS1 1AA"),
    "1 A Road, Cork": write("IE", "1 A Road", "Cork", "Co. Cork", ""),
    "1 A Road, Navan, Co. Meath": write("IE", "1 A Road", "Navan", "Co. Meath", ""),
    "Weg 1, 10115 Berlin": write("DE", "Weg 1", "Berlin", "", "10115"),
    "Via A 1, 20121 Milano MI": write("IT", "Via A 1", "Milano", "MI", "20121"),
    "Rua A, 1, Santos-SP, 11000-000": write("BR", "Rua A, 1", "Santos", "SP", "11000-000"),
    "Szeged, A utca 1., 6720": write("HU", "A utca 1.", "Szeged", "", "6720"),
    "A Sokak No: 1, 34122 Fatih/İstanbul": write("TR", "A Sokak No: 1", "Fatih", "İstanbul", "34122"),
    "A Sokak No: 1, 34122 İstanbul": write("TR", "A Sokak No: 1", "İstanbul", "İstanbul", "34122"),
    "〒530-0001 大阪府大阪市 90丁目1-1": write("JP", "90丁目1-1", "大阪市", "大阪府", "530-0001"),
    "90-1-1, Suita, Osaka, 564-0000": write("JP", "90-1-1", "Suita", "Osaka", "564-0000", true),
    "300000 天津市 分号路1号": write("CN", "分号路1号", "天津市", "天津市", "300000"),
    "1 شارع، القاهرة، 11511": write("EG", "1 شارع", "القاهرة", "القاهرة", "11511"),
    "1 A Lane, Lahore-54000": write("PK", "1 A Lane", "Lahore", "", "54000"),
    "1 A Lane, Cumilla": write("BD", "1 A Lane", "Cumilla", "", ""),
    "1 A Lane, Lahore": write("PK", "1 A Lane", "Lahore", "", ""),
    "A 1, Bakı": write("AZ", "A 1", "Bakı", "", ""),
    "A 1, Tórshavn": write("FO", "A 1", "Tórshavn", "", ""),
    "Jalan A No. 1, Jambi 36122": write("ID", "Jalan A No. 1", "Jambi", "Jambi", "36122"),
  };
  for (const [expected, line] of Object.entries(lines)) assert.equal(line, expected);
  assert.equal(writeLine("{street}, LT-{zip} {town}", { street: "A 1", zip: "", town: "Vilnius" }), "A 1, Vilnius");
});

test("addresses: in the letters of the country or in Latin ones", async () => {
  assert.match(await make("GR", { count: "1" }), /^(Οδός|Πλατεία) .+ \d+, \d{3} \d\d \p{Script=Greek}+/u);
  assert.match(await make("GR", { count: "1", script: "latin" }), /^(Odos|Plateia) .+ \d+, \d{3} \d\d \p{Lu}/u);
  // A tool remembers its fields, and that one is hidden for Spain.
  assert.match(await make("ES", { count: "1", script: "latin" }), /, \d{5} /);
  const { when } = tool.fields.find(({ id }) => id === "script");
  assert.deepEqual(
    ["GR", "JP", "ES", "SG"].filter((country) => when({ country })),
    ["GR", "JP"],
  );
  assert.match(await make("BE", { count: "300" }), /\d+ (rue|avenue).+(Bruxelles|Liège|Namur|Mons)/);
  assert.match(await make("BE", { count: "300" }), /(straat|laan|weg) \d+, \d{4} (Antwerpen|Gent|Brugge|Leuven)/);
});

test("addresses: CSV and JSON", async () => {
  const rows = JSON.parse(await make("CO", { format: "json", count: "300" }));
  assert.equal(rows.length, 300);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row), ["address", "city", "region", "postcode", "country"]);
    assert.ok(row.address && row.city && row.country === "CO" && row.postcode === "");
  }
  for (const { cells } of parseCsv(await make("ES", { format: "csv" }), ",")) assert.equal(cells.length, 5);
});
