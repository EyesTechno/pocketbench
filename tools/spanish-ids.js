import { below, digits, pick } from "./random.js";
import { twoDigits } from "./texts.js";

const PERSON_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

// The letter of a DNI or a NIE: the remainder of dividing by 23. A NIE starts with X, Y or Z, which count as 0, 1
// and 2.
// https://www.interior.gob.es/opencms/es/servicios-al-ciudadano/tramites-y-gestiones/dni/calculo-del-digito-de-control-del-nif-nie/
export function personLetter(number) {
  const digits = number.replace(/^[XYZ]/, (first) => "XYZ".indexOf(first));
  return PERSON_LETTERS[Number(digits) % PERSON_LETTERS.length];
}

// What the first letter of the NIF of an entity means: Orden EHA/451/2008,
// https://www.boe.es/buscar/act.php?id=BOE-A-2008-3580
export const ENTITIES = {
  A: { en: "public limited company", es: "sociedad anónima" },
  B: { en: "limited company", es: "sociedad de responsabilidad limitada" },
  C: { en: "general partnership", es: "sociedad colectiva" },
  D: { en: "limited partnership", es: "sociedad comanditaria" },
  E: { en: "joint ownership or estate", es: "comunidad de bienes o herencia yacente" },
  F: { en: "cooperative", es: "sociedad cooperativa" },
  G: { en: "association", es: "asociación" },
  H: { en: "owners of a building", es: "comunidad de propietarios" },
  J: { en: "civil partnership", es: "sociedad civil" },
  N: { en: "foreign entity", es: "entidad extranjera" },
  P: { en: "local authority", es: "corporación local" },
  Q: { en: "public body", es: "organismo público" },
  R: { en: "religious institution", es: "institución religiosa" },
  S: { en: "government department", es: "órgano de la Administración" },
  U: { en: "joint venture", es: "unión temporal de empresas" },
  V: { en: "other type of entity", es: "otro tipo de entidad" },
  W: {
    en: "branch of a foreign entity",
    es: "establecimiento permanente de una entidad extranjera",
  },
};

// The digit in even places counts once and the one in odd places twice, adding both digits when there are two. The
// check is what is missing to the next ten.
export function entityCheck(number) {
  const sum = [...number].reduce((total, text, i) => {
    const digit = Number(text) * (i % 2 ? 1 : 2);
    return total + (digit > 9 ? digit - 9 : digit);
  }, 0);
  const digit = (10 - (sum % 10)) % 10;
  return { digit: String(digit), letter: "JABCDEFGHI"[digit] };
}

// Public bodies and foreign entities end in a letter, as do the numbers that start with 00. Companies and buildings end
// in a digit, and the rest can have either.
export function endsIn(letter, number) {
  if ("NPQRSW".includes(letter) || number.startsWith("00")) return "letter";
  return "ABEH".includes(letter) ? "digit" : "either";
}

export const dni = () => {
  const number = digits(8);
  return number + personLetter(number);
};

export const nie = () => {
  const number = pick("XYZ") + digits(7);
  return number + personLetter(number);
};

export function cif(letters) {
  const letter = pick(letters);
  const number = twoDigits(1 + below(99)) + digits(5);
  const check = entityCheck(number);
  return letter + number + (endsIn(letter, number) === "letter" ? check.letter : check.digit);
}
