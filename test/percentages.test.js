import test from "node:test";
import assert from "node:assert/strict";
import { percentages } from "../tools/index.js";

const run = (x, y, { places = "2", lang = "en" } = {}) => percentages.run({ x, y, places }, lang);
const answers = (...given) => run(...given).map(({ value }) => value);
const answerTo = (question, ...given) => run(...given).find(({ label }) => label.en.startsWith(question)).value;

test("answers every question about two numbers at once", () => {
  const parts = run("15", "80").map(({ label, value }) => [label.en, value]);
  assert.deepEqual(parts, [
    ["15% of 80", "12"],
    ["80 plus 15%", "92"],
    ["80 minus 15%", "68"],
    ["What percentage of 80 is 15", "18.75%"],
    ["Change from 15 to 80", "+433.33%"],
    ["Price before a 15% discount, if now it is 80", "94.12"],
    ["Price without VAT, if 80 includes 15%", "69.57"],
    ["The VAT in 80, at 15%", "10.43"],
  ]);
});

test("takes the decimals and the thousands of each country", () => {
  const readings = [
    ["1,234.5", "en", "1234.5"],
    ["1.234,5", "en", "1234,5"],
    ["1.234,5", "es", "1234,5"],
    ["1 234 567,89", "es", "1234567,89"],
    ["1'234.5", "en", "1234.5"],
    ["€ 12.50", "en", "12.5"],
    ["12,50 €", "es", "12,5"],
    ["15 %", "es", "15"],
    [".5", "en", "0.5"],
    ["0.125", "es", "0.125"],
    ["1,234,567", "es", "1234567"],
  ];
  for (const [text, lang, number] of readings) {
    assert.equal(run(text, "7", { lang })[0].label.en, `${number}% of 7`, `${text} in ${lang}`);
  }
});

test("reads a number that could be two as people write in each language, and shows which one it took", () => {
  const read = (text, lang) => run("1", text, { lang })[0].label.en;
  assert.equal(read("1,234", "en"), "1% of 1234");
  assert.equal(read("1.234", "en"), "1% of 1.234");
  assert.equal(read("1.234", "es"), "1% of 1234");
  assert.equal(read("1,234", "es"), "1% of 1,234");
});

test("writes the decimals as they were typed, or else as the language does", () => {
  assert.equal(answerTo("What", "3", "8", { lang: "es" }), "37,5 %");
  assert.equal(answerTo("What", "3.0", "8", { lang: "es" }), "37.5 %");
  assert.equal(answerTo("What", "3,0", "8"), "37,5%");
});

test("is exact, without the errors of binary decimals", () => {
  assert.equal(answerTo("8.7% of", "8.7", "100", { places: "10" }), "8.7");
  assert.equal(answerTo("7% of", "7", "0.15", { places: "10" }), "0.0105");
  assert.equal(answerTo("1% of", "1", "123456789012345678", { places: "2" }), "1234567890123456.78");
  // 1.005 is below 1.005 in binary, and would become 1.
  assert.equal(answerTo("100% of", "100", "1.005"), "1.01");
});

test("says when it rounds, and copies only the number", () => {
  const [exact] = run("15", "80");
  assert.equal(exact.show, undefined);
  const rounded = run("1", "3").find(({ label }) => label.en.startsWith("What"));
  assert.deepEqual([rounded.value, rounded.show], ["33.33%", "≈ 33.33%"]);
});

test("does not round a small result to nothing", () => {
  assert.equal(answerTo("0.1% of", "0.1", "1.234"), "0.0012");
  assert.equal(answerTo("What", "1", "3000", { places: "0" }), "0.033%");
});

test("gives the direction of a change, also below zero", () => {
  assert.equal(answerTo("Change", "80", "60"), "-25%");
  assert.equal(answerTo("Change", "80", "80"), "0%");
  assert.equal(answerTo("Change", "-50", "20"), "+140%");
  assert.equal(answerTo("Change", "−50", "-75"), "-50%");
});

test("explains the questions without an answer and still gives the others", () => {
  assert.equal(answerTo("Change", "0", "5"), "Nothing grows from 0 by a percentage");
  assert.equal(answerTo("What", "5", "0"), "0 has no percentages");
  assert.equal(answerTo("Price before", "100", "5"), "Such a discount leaves nothing");
  assert.equal(answerTo("Price without", "-100", "5"), "There is no such rate");
  assert.equal(answers("0", "5")[0], "0");
});

test("waits for the second number and refuses what is not one", () => {
  assert.deepEqual(run("15", " "), []);
  for (const text of ["abc", "1,2,3", "1.2.3", "12 34", "1e5", "-", ".", "1,00,000", "9".repeat(41)]) {
    assert.throws(() => run(text, "1"), /is not a number/, text);
  }
});
