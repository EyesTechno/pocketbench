// Says where a text stops being JSON, why, and what to do. The errors of JSON.parse are in English and different in
// each browser. This runs only after JSON.parse refuses a text.
import { fail } from "./fail.js";
import { TextReader } from "./text-reader.js";

const SPACE = /[ \t\r\n]*/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?(?![\p{L}\p{N}.+-])/uy;
const WORD = /[\p{L}\p{N}_$.+-]+/uy;
const ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y;
const LITERALS = ["true", "false", "null"];
const OTHER_LITERALS = ["True", "False", "None", "undefined"];
const STARTS_VALUE = /["\p{L}\p{N}{[-]/u;
const STARTS_NAME = /[\p{L}\p{N}_$]/u;

// The cause of the mistake when one of these characters is outside a text.
const FOREIGN = [
  ["singleQuote", /['`]/],
  ["curlyQuote", /[“”„‘’‚«]/],
  ["comment", /[/#]/],
  ["hidden", /[\s\uFEFF\u200B]/],
];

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

// `cause` is a key of CAUSES.
class Mistake {
  constructor(cause, at) {
    this.cause = cause;
    this.at = at;
  }
}

// Reads as JSON.parse does. Each `check` throws the first Mistake that it finds.
class JsonChecker extends TextReader {
  findMistake() {
    try {
      this.checkValue();
      this.match(SPACE);
      return this.mistakeHere("more"); // JSON.parse refused the text, so it cannot be right up to the end.
    } catch (error) {
      if (error instanceof Mistake) return error;
      return new Mistake("unexpected", 0); // Nested too deep to follow.
    }
  }

  checkValue() {
    this.match(SPACE);
    if (this.take("{")) this.checkItems("}", () => this.checkMember());
    else if (this.take("[")) this.checkItems("]", () => this.checkValue());
    else if (this.character === '"') this.checkString();
    else if (!this.match(NUMBER)) this.checkWord();
  }

  checkItems(close, checkItem) {
    this.match(SPACE);
    if (this.take(close)) return;
    for (;;) {
      checkItem();
      this.match(SPACE);
      if (this.take(close)) return;
      const comma = this.at;
      if (!this.take(",")) throw this.mistakeHere(STARTS_VALUE.test(this.character) ? "noComma" : "unexpected");
      this.match(SPACE);
      if (this.character === close) throw new Mistake("lastComma", comma);
    }
  }

  checkMember() {
    if (this.character !== '"') throw this.mistakeHere(STARTS_NAME.test(this.character) ? "bareKey" : "unexpected");
    this.checkString();
    this.match(SPACE);
    if (!this.take(":")) throw this.mistakeHere("noColon");
    this.checkValue();
  }

  checkString() {
    const start = this.at;
    this.at++;
    while (!this.take('"')) {
      if (this.isOver || this.character < " ") throw new Mistake("openString", start);
      if (this.character !== "\\") this.at++;
      else if (!this.match(ESCAPE)) throw new Mistake("escape", this.at);
    }
  }

  checkWord() {
    const start = this.at;
    const [word] = this.match(WORD) ?? [""];
    if (LITERALS.includes(word)) return;
    this.at = start;
    if (OTHER_LITERALS.includes(word)) throw new Mistake("otherWord", start);
    if (/^[-+.\d]/.test(word)) throw new Mistake("number", start);
    throw this.mistakeHere(word ? "word" : "unexpected");
  }

  // A character that JSON never uses says more about the mistake than `cause`.
  mistakeHere(cause) {
    const known = this.isOver ? "end" : FOREIGN.find(([, characters]) => characters.test(this.character))?.[0];
    return new Mistake(known ?? cause, this.at);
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
  const { at, cause } = new JsonChecker(text).findMistake();
  const [placeEn, placeEs] = writePlace(text, at);
  const seen = text
    .slice(at, at + 20)
    .split("\n")[0]
    .trim();
  const quote = seen ? ` (${seen})` : "";
  const [en, es] = CAUSES[cause];
  return fail(`Not valid JSON, ${placeEn}${quote}. ${en}`, `No es un JSON válido, ${placeEs}${quote}. ${es}`);
}
