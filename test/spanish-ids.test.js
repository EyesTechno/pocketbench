import test from "node:test";
import assert from "node:assert/strict";
import { spanishId, spanishIdCheck } from "../tools/index.js";

const make = (kind, count = "1000") => spanishId.run({ kind, count }).split("\n");
const check = (text, lang = "en") => spanishIdCheck.run({ text }, lang).replace(/^.*?: /, "");

test("knows numbers that are public", () => {
  // The example of the Ministry of the Interior.
  assert.equal(check("12345678Z"), "valid DNI");
  for (const id of ["00000000T", "X1234567L", "Y1234567X", "Z1234567R"]) {
    assert.match(check(id), /^valid (DNI|NIE)$/, id);
  }
  // Telefónica, Santander, BBVA, the tax agency and the city council of Madrid, from their own websites.
  for (const id of ["A28015865", "A39000013", "A48265169", "Q2826000H", "P2807900B"]) {
    assert.match(check(id), /^valid CIF/, id);
  }
  assert.equal(check("Q2826000H", "es"), "CIF válido: organismo público");
});

test("reads them as people write them", () => {
  for (const id of ["12.345.678-Z", " 12345678z ", "ES12345678Z", "12345678 Z"]) {
    assert.equal(check(id), "valid DNI", id);
  }
  assert.match(check("ESA28015865"), /^valid CIF/);
});

test("says what is wrong", () => {
  const cases = {
    "12345678A": "the letter of that DNI should be Z, not A",
    X1234567A: "the letter of that NIE should be L, not A",
    12345678: "the letter at the end is missing: 12345678Z",
    "1234567L": "the zeros at the start are missing: 01234567L",
    "123456789Z": "a DNI has 8 digits, and this one 9",
    X12345678Z: "a NIE has 7 digits after the X, and this one 8",
    "123Z": "a DNI has 8 digits, and this one 3",
    A28015864: "it should end in 5, not 4",
    A2801586E: "it should end in 5, not E",
    Q28260008: "it should end in H, not 8",
    G28015864: "it should end in 5 or E, not 4",
    A2801586: "a CIF has 9 characters, and this one 8",
    I28015865: "no number starts with I",
    "12345678ñ": '"Ñ" cannot be part of it',
    A1B2: "it does not have the shape of a DNI, a NIE or a CIF",
    "🎉": '"🎉" cannot be part of it',
  };
  for (const [id, message] of Object.entries(cases)) assert.equal(check(id), `not valid: ${message}`, id);
  assert.match(check("K1234567A"), /cannot be checked$/);
  assert.match(check("1".repeat(50)), /too long/);
  assert.equal(check("12345678A", "es"), "no válido: la letra de ese DNI debería ser Z, no A");
  assert.equal(spanishIdCheck.run({ text: "12345678Z\n\nX1\n" }, "en").split("\n").length, 2);
  assert.throws(() => spanishIdCheck.run({ text: " \n" }, "en"), /at least one/);
});

test("creates different numbers that are valid", () => {
  const shapes = {
    dni: /^\d{8}[A-Z]$/,
    nie: /^[XYZ]\d{7}[A-Z]$/,
    cif: /^[AB]\d{8}$/,
    entity: /^[C-HJNP-SUVW]\d{7}[\dA-J]$/,
    any: /^[\dA-Z]\d{7}[\dA-Z]$/,
  };
  for (const [kind, shape] of Object.entries(shapes)) {
    const list = make(kind);
    assert.equal(new Set(list).size, 1000);
    for (const id of list) {
      assert.match(id, shape);
      assert.match(check(id), /^valid/, id);
    }
  }
  assert.equal(new Set(make("entity").map((id) => id[0])).size, 15);
  // Changing any digit of a DNI changes its letter.
  for (const id of make("dni", "20")) {
    for (let i = 0; i < 8; i++) {
      assert.match(check(id.slice(0, i) + ((Number(id[i]) + 1) % 10) + id.slice(i + 1)), /^not valid/);
    }
  }
  for (const count of ["", "0", "1001", "1.5"]) assert.throws(() => make("dni", count), /1 to 1000/);
});
