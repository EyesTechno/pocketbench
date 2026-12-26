import { fail } from "./fail.js";
import { ENTITIES, endsIn, entityCheck, personLetter } from "./spanish-ids.js";

const bad = (en, es) => ({ en: `not valid: ${en}`, es: `no válido: ${es}` });

function check(text) {
  // An intra-community VAT number is the same with ES in front.
  const id = text.toUpperCase().replace(/[\s.\-/]/g, "").replace(/^ES(?=[A-Z\d]{9}$)/, "");
  const strange = id.match(/[^A-Z\d]/u);
  if (strange) return bad(`"${String.fromCodePoint(id.codePointAt(strange.index))}" cannot be part of it`, `«${String.fromCodePoint(id.codePointAt(strange.index))}» no puede formar parte del número`);
  let m = id.match(/^([XYZ]?)(\d+)([A-Z]?)$/);
  if (m) {
    const [, first, number, letter] = m, name = first ? "NIE" : "DNI", size = first ? 7 : 8;
    if (number.length > size) return bad(`a ${name} has ${size} digits${first ? ` after the ${first}` : ""}, and this one ${number.length}`, `un ${name} tiene ${size} números${first ? ` después de la ${first}` : ""}, y este ${number.length}`);
    const full = first + number.padStart(size, "0"), right = personLetter(full);
    if (number.length < size) {
      // Spreadsheets remove the zeros at the start.
      if (letter === right && number.length > size - 3) return bad(`the zeros at the start are missing: ${full}${right}`, `faltan los ceros del principio: ${full}${right}`);
      return bad(`a ${name} has ${size} digits${first ? ` after the ${first}` : ""}, and this one ${number.length}`, `un ${name} tiene ${size} números${first ? ` después de la ${first}` : ""}, y este ${number.length}`);
    }
    if (!letter) return bad(`the letter at the end is missing: ${full}${right}`, `falta la letra del final: ${full}${right}`);
    return letter === right ? { en: `valid ${name}`, es: `${name} válido` } : bad(`the letter of that ${name} should be ${right}, not ${letter}`, `la letra de ese ${name} debería ser ${right}, no ${letter}`);
  }
  if (/^[KLM][A-Z\d]{7}[A-Z]$/.test(id)) return { en: "it has the shape of a NIF of type K, L or M, but how its letter is worked out is not published, so it cannot be checked", es: "tiene la forma de un NIF de tipo K, L o M, pero no está publicado cómo se calcula su letra, así que no se puede comprobar" };
  m = id.match(/^([A-Z])(\d*)([A-Z]?)$/);
  if (!m) return bad("it does not have the shape of a DNI, a NIE or a CIF", "no tiene la forma de un DNI, un NIE ni un CIF");
  const [, first, rest, last] = m;
  if (!Object.hasOwn(ENTITIES, first)) return bad(`no number starts with ${first}`, `ningún número empieza por ${first}`);
  if (rest.length + last.length !== 8) return bad(`a CIF has 9 characters, and this one ${id.length}`, `un CIF tiene 9 caracteres, y este ${id.length}`);
  const number = rest.slice(0, 7), given = last || rest[7], { digit, letter } = entityCheck(number), end = endsIn(first, number);
  const right = end === "letter" ? [letter] : end === "digit" ? [digit] : [digit, letter];
  if (right.includes(given)) return { en: `valid CIF: ${ENTITIES[first].en}`, es: `CIF válido: ${ENTITIES[first].es}` };
  return bad(`it should end in ${right.join(" or ")}, not ${given}`, `debería terminar en ${right.join(" o ")}, no en ${given}`);
}

export default {
  name: { en: "DNI, NIE and CIF validator", es: "Validar DNI, NIE y CIF" },
  about: { en: "See if the letter or digit at the end is right, or what is wrong. It cannot tell if the number exists", es: "Si la letra o el dígito final es correcto, y qué falla. No dice si el número existe" },
  category: "generate",
  fields: [{ id: "text", type: "textarea", label: { en: "Numbers, one per line", es: "Números, uno por línea" }, example: "12345678Z\nX-1234567-L\nA28015865\n12345678A\n1234567L" }],
  run({ text }, lang) {
    const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!lines.length) throw fail("Type at least one number.", "Escribe al menos un número.");
    if (lines.length > 10000) throw fail("The limit is 10,000 numbers at a time.", "El límite son 10.000 números a la vez.");
    return lines.map((line) => `${line}: ${line.length > 40 ? bad("it is too long", "es demasiado largo")[lang] : check(line)[lang]}`).join("\n");
  },
};
