import { fail } from "./fail.js";

const SIMPLE = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", 0: "\0", "\n": "", "\u2028": "", "\u2029": "" };
const code = (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`;
const unquote = (text, marks) => (text.length > 1 && marks.includes(text[0]) && text.endsWith(text[0]) ? text.slice(1, -1) : text);
const broken = (what) => fail(`This is not valid: ${what}`, `Esto no es válido: ${what}`);

const LANGUAGES = {
  json: {
    escape: (text) => JSON.stringify(text),
    unescape(text) {
      const inside = unquote(text.trim(), '"');
      try { return JSON.parse(`"${inside}"`); } catch (e) { throw fail(`Not a JSON string: ${e.message}`, `No es un texto de JSON: ${e.message}`); }
    },
  },
  js: {
    // </script would end a script inside HTML, and U+2028 broke strings before 2019.
    escape: (text) => `'${text.replace(/[\\']/g, "\\$&").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t").replace(/[\0-\x1f\x7f\u2028\u2029]|\p{Cs}/gu, code).replace(/<\/(?=script)/gi, "<\\/")}'`,
    unescape: (text) => unquote(text.trim(), "'\"`").replace(/\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(\r\n|[^]|$))/g, (whole, point, unit, byte, c) => {
      if (point) { if (parseInt(point, 16) > 0x10ffff) throw broken(whole); return String.fromCodePoint(parseInt(point, 16)); }
      if (unit || byte) return String.fromCharCode(parseInt(unit || byte, 16));
      if (c === "" || /[ux1-9]/.test(c)) throw broken(whole);
      return c === "\r\n" ? "" : SIMPLE[c] ?? c;
    }),
  },
  shell: {
    escape(text) {
      if (text.includes("\0")) throw fail("A shell argument cannot contain the NUL character.", "Un argumento de la consola no puede contener el carácter NUL.");
      return `'${text.replaceAll("'", "'\\''")}'`;
    },
    unescape: (text) => text.trim().replace(/\$(?=')|'([^']*)'|"((?:[^"\\]|\\[^])*)"|\\([^]|$)|['"]/g, (whole, single, double, c) => {
      if (single !== undefined) return single;
      if (double !== undefined) return double.replace(/\\([$`"\\\n])/g, (_, d) => (d === "\n" ? "" : d));
      if (c) return c === "\n" ? "" : c;
      throw whole === "$" ? fail("$'…' quotes are not supported.", "Las comillas $'…' no se admiten.") : whole[0] === "\\" ? broken(whole) : fail("A quote never closes.", "Hay unas comillas sin cerrar.");
    }),
  },
  regex: {
    escape: (text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t"),
    unescape: (text) => text.replace(/\\([^]|$)/g, (whole, c) => {
      if (!c || /[a-z0-9]/i.test(c) && !"nrtfv".includes(c)) throw fail(`${whole} does not stand for one fixed character.`, `${whole} no equivale a un único carácter fijo.`);
      return "nrtfv".includes(c) ? SIMPLE[c] : c;
    }),
  },
};

export default {
  name: { en: "String escaper", es: "Escapar cadenas" },
  about: { en: "Quote text for JSON, JavaScript, a shell or a regular expression, and back", es: "Entrecomilla texto para JSON, JavaScript, la consola o una expresión regular, y al revés" },
  category: "encode",
  fields: [
    { id: "text", type: "textarea", label: { en: "Text", es: "Texto" }, example: 'It\'s "quoted"\nC:\\new' },
    { id: "language", type: "select", label: { en: "For", es: "Para" }, options: { json: { en: "JSON", es: "JSON" }, js: { en: "JavaScript", es: "JavaScript" }, shell: { en: "Shell (sh, bash, zsh)", es: "Consola (sh, bash, zsh)" }, regex: { en: "Regular expression", es: "Expresión regular" } } },
    { id: "mode", type: "select", label: { en: "Action", es: "Acción" }, options: { escape: { en: "Escape", es: "Escapar" }, unescape: { en: "Unescape", es: "Quitar el escape" } } },
  ],
  run: ({ text, language, mode }) => LANGUAGES[language][mode](text),
};
