import { fail } from "./fail.js";
import { ENTITIES, endsIn, entityCheck, personLetter } from "./spanish-ids.js";

const MOST_LINES = 10000;
const MOST_LETTERS = 40;

const wrong = (en, es) => ({ en: `not valid: ${en}`, es: `no válido: ${es}` });

// Checks a DNI, or a NIE if it has a first letter.
function checkPerson(first, number, letter) {
  const name = first ? "NIE" : "DNI";
  const size = first ? 7 : 8;
  const full = first + number.padStart(size, "0");
  const right = personLetter(full);
  const missing = size - number.length;
  // Spreadsheets remove the zeros at the start.
  if ((missing === 1 || missing === 2) && letter === right) {
    return wrong(
      `the zeros at the start are missing: ${full}${right}`,
      `faltan los ceros del principio: ${full}${right}`,
    );
  }
  if (missing) {
    return wrong(
      `a ${name} has ${size} digits${first ? ` after the ${first}` : ""}, and this one ${number.length}`,
      `un ${name} tiene ${size} números${first ? ` después de la ${first}` : ""}, y este ${number.length}`,
    );
  }
  if (!letter) {
    return wrong(`the letter at the end is missing: ${full}${right}`, `falta la letra del final: ${full}${right}`);
  }
  if (letter === right) return { en: `valid ${name}`, es: `${name} válido` };
  return wrong(
    `the letter of that ${name} should be ${right}, not ${letter}`,
    `la letra de ese ${name} debería ser ${right}, no ${letter}`,
  );
}

function checkEntity(id) {
  const [match, first, rest, last] = id.match(/^([A-Z])(\d*)([A-Z]?)$/) || [];
  if (!match) {
    return wrong(
      "it does not have the shape of a DNI, a NIE or a CIF",
      "no tiene la forma de un DNI, un NIE ni un CIF",
    );
  }
  if (!Object.hasOwn(ENTITIES, first)) {
    return wrong(`no number starts with ${first}`, `ningún número empieza por ${first}`);
  }
  if (rest.length + last.length !== 8) {
    return wrong(`a CIF has 9 characters, and this one ${id.length}`, `un CIF tiene 9 caracteres, y este ${id.length}`);
  }
  const number = rest.slice(0, 7);
  const given = last || rest[7];
  const { digit, letter } = entityCheck(number);
  const right = { letter: [letter], digit: [digit], either: [digit, letter] }[endsIn(first, number)];
  if (right.includes(given)) return { en: `valid CIF: ${ENTITIES[first].en}`, es: `CIF válido: ${ENTITIES[first].es}` };
  return wrong(
    `it should end in ${right.join(" or ")}, not ${given}`,
    `debería terminar en ${right.join(" o ")}, no en ${given}`,
  );
}

function check(text) {
  if (text.length > MOST_LETTERS) return wrong("it is too long", "es demasiado largo");
  // An intra-community VAT number is the same with ES in front.
  const id = text
    .toUpperCase()
    .replace(/[\s.\-/]/g, "")
    .replace(/^ES(?=[A-Z\d]{9}$)/, "");
  const strange = id.search(/[^A-Z\d]/);
  if (strange >= 0) {
    const character = String.fromCodePoint(id.codePointAt(strange));
    return wrong(`"${character}" cannot be part of it`, `«${character}» no puede formar parte del número`);
  }
  const person = id.match(/^([XYZ]?)(\d+)([A-Z]?)$/);
  if (person) return checkPerson(...person.slice(1));
  if (/^[KLM][A-Z\d]{7}[A-Z]$/.test(id)) {
    return {
      en:
        "it has the shape of a NIF of type K, L or M, but how its letter is worked out is not published, so it " +
        "cannot be checked",
      es:
        "tiene la forma de un NIF de tipo K, L o M, pero no está publicado cómo se calcula su letra, así que " +
        "no se puede comprobar",
    };
  }
  return checkEntity(id);
}

export default {
  name: { en: "DNI, NIE and CIF validator", es: "Validar DNI, NIE y CIF" },
  about: {
    en: "See if the letter or digit at the end is right, or what is wrong. It cannot tell if the number exists",
    es: "Si la letra o el dígito final es correcto, y qué falla. No dice si el número existe",
  },
  category: "generate",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Numbers, one per line", es: "Números, uno por línea" },
      example: "12345678Z\nX-1234567-L\nA28015865\n12345678A\n1234567L",
    },
  ],

  run({ text }, lang) {
    const lines = text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) throw fail("Type at least one number.", "Escribe al menos un número.");
    if (lines.length > MOST_LINES) {
      throw fail("The limit is 10,000 numbers at a time.", "El límite son 10.000 números a la vez.");
    }
    return lines.map((line) => `${line}: ${check(line)[lang]}`).join("\n");
  },
};
