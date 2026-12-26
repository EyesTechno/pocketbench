import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";

const WORDS = { true: "true", false: "false", null: "null", undefined: "null", True: "true", False: "false", None: "null" };
const ESCAPES = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", 0: "\0" };

// Reads JSON5, JavaScript object literals and Python dictionaries, and writes strict JSON.
function convert(text) {
  let at = 0;
  const wrong = () => {
    const before = text.slice(0, at).split("\n"), where = `${before.length}:${before.at(-1).length + 1}`, seen = text.slice(at, at + 12).split("\n")[0];
    return at < text.length ? fail(`Cannot read this at ${where} (line:column): ${seen}`, `No se entiende esto en ${where} (línea:columna): ${seen}`) : fail("The text ends too soon.", "El texto termina antes de tiempo.");
  };
  const match = (regex) => { regex.lastIndex = at; const found = regex.exec(text)?.[0]; if (found) at += found.length; return found; };
  const blank = () => { while (match(/[\s\uFEFF]+|\/\/[^\n]*|#[^\n]*/y) || comment()); };
  const comment = () => { if (!text.startsWith("/*", at)) return false; const end = text.indexOf("*/", at + 2); if (end < 0) throw wrong(); at = end + 2; return true; };

  function string() {
    const mark = text[at], start = at++;
    let out = "";
    for (;;) {
      out += match(mark === "'" ? /[^'\\\n]+/y : mark === '"' ? /[^"\\\n]+/y : /[^`\\$]+/y) || "";
      const c = text[at];
      if (c === undefined) { at = start; throw fail("A quote never closes.", "Hay unas comillas sin cerrar."); }
      if (c === mark) { at++; return out; }
      if (c === "$" && text[at + 1] !== "{") { out += c; at++; continue; }
      if (c !== "\\") throw wrong();
      const code = match(/\\(?:u\{[0-9a-fA-F]{1,6}\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|U[0-9a-fA-F]{8})/y); // \U is from Python.
      if (code) { const n = parseInt(code.replace(/[^0-9a-f]/gi, ""), 16); if (n > 0x10ffff) throw wrong(); out += code[2] === "{" || code[1] === "U" ? String.fromCodePoint(n) : String.fromCharCode(n); continue; }
      if (/[ux1-9]/.test(text[at + 1] ?? "u")) throw wrong();
      const next = match(/\\(?:\r\n|[^])/y).slice(1);
      out += /[\r\n\u2028\u2029]/.test(next) ? "" : ESCAPES[next] ?? next;
    }
  }
  function key() {
    if (/["'`]/.test(text[at])) return string();
    const name = match(/[\p{ID_Start}$_][\p{ID_Continue}$]*|\d+/uy);
    if (!name) throw wrong();
    return name;
  }
  function list(close, item) {
    const out = [];
    for (at++; ;) {
      blank();
      if (match(close)) return out;
      out.push(item());
      blank();
      if (!match(/,/y)) { if (match(close)) return out; throw wrong(); }
    }
  }
  function value() {
    blank();
    const c = text[at];
    if (c === "{") return `{${list(/\}/y, () => { const name = key(); blank(); if (!match(/:/y)) throw wrong(); return `${JSON.stringify(name)}:${value()}`; }).join(",")}}`;
    if (c === "[") return `[${list(/\]/y, value).join(",")}]`;
    if (c === "(") return `[${list(/\)/y, value).join(",")}]`; // A Python tuple.
    if (c === '"' || c === "'" || c === "`") return JSON.stringify(string());
    const start = at, number = match(/[-+]?(?:0x[0-9a-f]+|(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)n?(?![\w.])/iy);
    if (number) {
      const plain = number.replace(/^\+|n$/g, "");
      if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(plain)) return plain;
      if (/x/i.test(plain)) return `${plain.startsWith("-") ? "-" : ""}${BigInt(plain.replace("-", ""))}`;
      if (/^-?0\d/.test(plain)) { at = start; throw wrong(); }
      return plain.replace(/^(-?)\./, "$10.").replace(/\.(?!\d)/, "");
    }
    const word = match(/[\p{ID_Start}$_][\p{ID_Continue}$]*/uy);
    if (word && Object.hasOwn(WORDS, word)) return WORDS[word];
    at = start;
    if (word === "NaN" || word === "Infinity") throw fail(`JSON has no way to write ${word}.`, `JSON no tiene forma de escribir ${word}.`);
    throw wrong();
  }
  const out = value();
  blank(); match(/;/y); blank();
  if (at < text.length) throw wrong();
  return out;
}

export default {
  name: { en: "Fix JSON", es: "Arreglar JSON" },
  about: { en: "Turn JSON5, JavaScript objects or Python dictionaries into strict JSON", es: "Convierte JSON5, objetos de JavaScript o diccionarios de Python en JSON estricto" },
  category: "data",
  file: "data.json",
  fields: [{ id: "text", type: "textarea", label: { en: "Almost JSON", es: "Casi JSON" }, example: "{\n  // Comments, single quotes and loose commas\n  name: 'Ada',\n  tags: ['math', 'code',],\n  active: True,\n}" }],
  run: ({ text }) => JSON.stringify(parseJson(convert(text)), null, 2),
};
