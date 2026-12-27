import { fail } from "./fail.js";

const SIMPLE = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", 0: "\0", "\n": "", "\u2028": "", "\u2029": "" };
const toCode = (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`;

// The text without the quotes around it, if it has some of these.
function unquote(text, marks) {
  const isQuoted = text.length > 1 && marks.includes(text[0]) && text.endsWith(text[0]);
  return isQuoted ? text.slice(1, -1) : text;
}

const broken = (what) => fail(`This is not valid: ${what}`, `Esto no es válido: ${what}`);

// A whole escape, such as \n or \u00e9, or a character that a string of JSON cannot have alone.
const JSON_PARTS = /\\(?:["\\/bfnrt]|u[\da-fA-F]{4})|["\\\0-\x1f]/g;

// Says what is wrong in a text that JSON.parse refuses. Its own errors are in English and different in each browser.
function notJson(text) {
  let at = 0;
  for (const part of text.matchAll(JSON_PARTS)) {
    at = part.index;
    if (part[0].length === 1) break;
  }
  const seen = text.slice(at, at + 10);
  if (seen[0] === '"') {
    return fail(
      `Not a JSON string: a " inside it needs a \\ before: ${seen}`,
      `No es un texto de JSON: una " de dentro necesita una \\ delante: ${seen}`,
    );
  }
  if (seen[0] === "\\") {
    return fail(
      `Not a JSON string: this is not a valid escape: ${seen}`,
      `No es un texto de JSON: este escape no es válido: ${seen}`,
    );
  }
  return fail(
    "Not a JSON string: it has a line break or a tab, which JSON writes as \\n or \\t.",
    "No es un texto de JSON: tiene un salto de línea o un tabulador, que JSON escribe como \\n o \\t.",
  );
}

// The $ of $'…', 'single' and "double" quotes, a \ with what follows, and a quote alone.
const SHELL_PARTS = /\$(?=')|'([^']*)'|"((?:[^"\\]|\\[^])*)"|\\([^]|$)|['"]/g;

const LANGUAGES = {
  json: {
    escape: (text) => JSON.stringify(text),
    unescape(text) {
      const inside = unquote(text.trim(), '"');
      try {
        return JSON.parse(`"${inside}"`);
      } catch {
        throw notJson(inside);
      }
    },
  },
  js: {
    // </script would end a script inside HTML, and U+2028 broke strings before 2019.
    escape: (text) =>
      `'${text
        .replace(/[\\']/g, "\\$&")
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\t/g, "\\t")
        .replace(/[\0-\x1f\x7f\u2028\u2029]|\p{Cs}/gu, toCode)
        .replace(/<\/(?=script)/gi, "<\\/")}'`,
    unescape: (text) =>
      unquote(text.trim(), "'\"`").replace(
        /\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(\r\n|[^]|$))/g,
        (whole, point, unit, byte, character) => {
          if (point) {
            const code = parseInt(point, 16);
            if (code > 0x10ffff) throw broken(whole);
            return String.fromCodePoint(code);
          }
          if (unit || byte) return String.fromCharCode(parseInt(unit || byte, 16));
          if (character === "" || /[ux1-9]/.test(character)) throw broken(whole);
          return character === "\r\n" ? "" : (SIMPLE[character] ?? character);
        },
      ),
  },
  shell: {
    escape(text) {
      if (text.includes("\0")) {
        throw fail(
          "A shell argument cannot contain the NUL character.",
          "Un argumento de la consola no puede contener el carácter NUL.",
        );
      }
      return `'${text.replaceAll("'", "'\\''")}'`;
    },
    unescape: (text) =>
      text.trim().replace(SHELL_PARTS, (whole, single, double, escaped) => {
        if (single !== undefined) return single;
        if (double !== undefined) return double.replace(/\\([$`"\\\n])/g, (_, mark) => (mark === "\n" ? "" : mark));
        if (escaped) return escaped === "\n" ? "" : escaped;
        if (whole === "$") throw fail("$'…' quotes are not supported.", "Las comillas $'…' no se admiten.");
        if (whole === "\\") throw broken(whole);
        throw fail("A quote never closes.", "Hay unas comillas sin cerrar.");
      }),
  },

  regex: {
    escape: (text) =>
      text
        .replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\t/g, "\\t"),
    unescape: (text) =>
      text.replace(/\\([^]|$)/g, (whole, character) => {
        const isControl = "nrtfv".includes(character);
        if (!character || (/[a-z0-9]/i.test(character) && !isControl)) {
          throw fail(
            `${whole} does not stand for one fixed character.`,
            `${whole} no equivale a un único carácter fijo.`,
          );
        }
        return isControl ? SIMPLE[character] : character;
      }),
  },
};

export default {
  name: { en: "String escaper", es: "Escapar cadenas" },
  about: {
    en: "Quote text for JSON, JavaScript, a shell or a regular expression, and back",
    es: "Entrecomilla texto para JSON, JavaScript, la consola o una expresión regular, y al revés",
  },
  category: "encode",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Text", es: "Texto" },
      example: 'It\'s "quoted"\nC:\\new',
    },
    {
      id: "language",
      type: "select",
      label: { en: "For", es: "Para" },
      options: {
        json: { en: "JSON", es: "JSON" },
        js: { en: "JavaScript", es: "JavaScript" },
        shell: { en: "Shell (sh, bash, zsh)", es: "Consola (sh, bash, zsh)" },
        regex: { en: "Regular expression", es: "Expresión regular" },
      },
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: { escape: { en: "Escape", es: "Escapar" }, unescape: { en: "Unescape", es: "Quitar el escape" } },
    },
  ],

  run: ({ text, language, mode }) => LANGUAGES[language][mode](text),
};
