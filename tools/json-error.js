// Says where a text stops being JSON, why, and what to do. The errors of JSON.parse are in English and different in
// each browser. This runs only after JSON.parse refuses a text.
import { fail } from "./fail.js";

const SPACE = /[ \t\r\n]*/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?(?![\p{L}\p{N}.+-])/uy;
const WORD = /[\p{L}\p{N}_$.+-]+/uy;
const LITERALS = ["true", "false", "null"];
const OTHER_LITERALS = ["True", "False", "None", "undefined"];
const CURLY_QUOTE = /[“”„‘’‚«]/;

const CAN_FIX = [" Fix JSON writes it for you.", " «Arreglar JSON» lo escribe por ti."];
const withFix = (en, es) => [en + CAN_FIX[0], es + CAN_FIX[1]];

const CAUSES = {
  end: [
    "The text ends too soon. Look for a bracket or a quote that never closes, or copy it again whole.",
    "El texto termina antes de tiempo. Busca una llave o unas comillas sin cerrar, o cópialo otra vez entero.",
  ],
  openString: ["This quote never closes in its line.", "Estas comillas no se cierran en su línea."],
  escape: [
    'After a \\ only " \\ / b f n r t u can go. For a normal \\, write two.',
    'Detrás de \\ solo puede ir " \\ / b f n r t u. Para una \\ normal, escribe dos.',
  ],
  singleQuote: withFix('JSON uses double quotes ("), not single ones.', 'JSON usa comillas dobles ("), no simples.'),
  curlyQuote: withFix(
    'These are curly quotes, as Word writes them. JSON uses straight ones (").',
    'Estas comillas son tipográficas, como las de Word. JSON usa las rectas (").',
  ),
  comment: withFix("JSON has no comments.", "JSON no tiene comentarios."),
  lastComma: withFix("There is a comma after the last one.", "Sobra la coma detrás del último."),
  bareKey: withFix('This name needs double quotes (").', 'Este nombre necesita comillas dobles (").'),
  noComma: ["A comma is missing before this.", "Falta una coma antes de esto."],
  noColon: ["A colon is missing before this.", "Faltan los dos puntos antes de esto."],
  number: ["JSON does not write numbers like this one.", "JSON no escribe así los números."],
  word: [
    'JSON only knows the words true, false and null. A text needs double quotes (").',
    'JSON solo conoce las palabras true, false y null. Un texto necesita comillas dobles (").',
  ],
  otherWord: withFix("JSON only knows true, false and null.", "JSON solo conoce true, false y null."),
  more: [
    "The JSON has ended and there is more text. If each line is a JSON, use JSON Lines.",
    "El JSON ha terminado y hay más texto. Si cada línea es un JSON, usa JSON Lines.",
  ],
  hidden: withFix(
    "There is a space here that JSON does not accept, usual in text copied from a page.",
    "Aquí hay un espacio que JSON no acepta, habitual en texto copiado de una página.",
  ),
  unexpected: ["This cannot go here.", "Esto no puede ir aquí."],
};

// Reads the text as JSON.parse does, and throws { at, cause } where it stops.
function readUntilWrong(text) {
  let at = 0;

  const stop = (cause, where = at) => {
    throw { at: where, cause };
  };

  function take(pattern) {
    pattern.lastIndex = at;
    const [found] = pattern.exec(text) || [""];
    at += found.length;
    return found;
  }

  // What a character that JSON never uses there tells about the mistake.
  function stopHere(cause) {
    const next = text[at];
    if (next === undefined) stop("end");
    if (next === "'" || next === "`") stop("singleQuote");
    if (CURLY_QUOTE.test(next)) stop("curlyQuote");
    if (next === "/" || next === "#") stop("comment");
    if (/[\s\uFEFF\u200B]/.test(next)) stop("hidden");
    stop(cause);
  }

  function readString() {
    const start = at;
    at++;
    while (text[at] !== '"') {
      if (text[at] === undefined || text[at] < " ") stop("openString", start);
      if (text[at] === "\\" && !/^\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/.test(text.slice(at, at + 6))) stop("escape");
      at += text[at] === "\\" ? 2 : 1;
    }
    at++;
  }

  function readItems(close, readItem) {
    at++;
    take(SPACE);
    if (text[at] === close) {
      at++;
      return;
    }
    for (;;) {
      readItem();
      take(SPACE);
      if (text[at] === close) {
        at++;
        return;
      }
      if (text[at] !== ",") stopHere(/["\p{L}\p{N}{[-]/u.test(text[at]) ? "noComma" : "unexpected");
      const comma = at;
      at++;
      take(SPACE);
      if (text[at] === close) stop("lastComma", comma);
    }
  }

  function readMember() {
    if (text[at] !== '"') stopHere(/[\p{L}\p{N}_$]/u.test(text[at]) ? "bareKey" : "unexpected");
    readString();
    take(SPACE);
    if (text[at] !== ":") stopHere("noColon");
    at++;
    readValue();
  }

  function readWord() {
    const start = at;
    const word = take(WORD);
    if (LITERALS.includes(word)) return;
    at = start;
    if (OTHER_LITERALS.includes(word)) stop("otherWord");
    if (/^[-+.\d]/.test(word)) stop("number");
    stopHere(word ? "word" : "unexpected");
  }

  function readValue() {
    take(SPACE);
    if (text[at] === "{") readItems("}", readMember);
    else if (text[at] === "[") readItems("]", readValue);
    else if (text[at] === '"') readString();
    else if (!take(NUMBER)) readWord();
  }

  readValue();
  take(SPACE);
  stopHere("more");
}

function findMistake(text) {
  try {
    return readUntilWrong(text);
  } catch (mistake) {
    if (mistake.cause) return mistake;
    return { at: 0, cause: "unexpected" }; // Nested too deep to follow.
  }
}

// "line 3, column 5", or only the column if the text is a single line.
function writePlace(text, at) {
  const before = text.slice(0, at).split("\n");
  const [line, column] = [before.length, before.at(-1).length + 1];
  if (!text.trim().includes("\n")) return [`column ${column}`, `columna ${column}`];
  return [`line ${line}, column ${column}`, `línea ${line}, columna ${column}`];
}

export function jsonError(text) {
  if (!text.trim()) return fail("There is no JSON here. Paste it first.", "Aquí no hay ningún JSON. Pégalo primero.");
  const { at, cause } = findMistake(text);
  const [placeEn, placeEs] = writePlace(text, at);
  const seen = text
    .slice(at, at + 20)
    .split("\n")[0]
    .trim();
  const quote = seen ? ` (${seen})` : "";
  const [en, es] = CAUSES[cause];
  return fail(`Not valid JSON, ${placeEn}${quote}. ${en}`, `No es un JSON válido, ${placeEs}${quote}. ${es}`);
}
