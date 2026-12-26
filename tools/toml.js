import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";

const ESCAPES = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" };
const DATE = /(\d{4})-(\d\d)-(\d\d)(?:[Tt ](\d\d):(\d\d):(\d\d)(?:\.\d+)?([Zz]|[-+]\d\d:\d\d)?)?|(\d\d):(\d\d):(\d\d)(?:\.\d+)?/y;
const CONTROL = /[\0-\x08\x0b-\x1f\x7f]/;

// TOML 1.0. Dates have no equivalent in JSON and stay as text.
function parseToml(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  let at = 0;
  // How each table was made decides what can be added to it later.
  const made = new WeakMap(), root = Object.create(null);
  const wrong = (en, es) => { const line = text.slice(0, at).split("\n").length; return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`); };
  const unexpected = () => { const seen = text.slice(at, at + 20).split("\n")[0]; return seen ? wrong(`unexpected text: ${seen}`, `texto inesperado: ${seen}`) : wrong("something is missing at the end of the line.", "falta algo al final de la línea."); };
  const match = (regex) => { regex.lastIndex = at; const found = regex.exec(text); if (found) at += found[0].length; return found; };
  const spaces = () => match(/[ \t]*/y);
  const comment = () => { const found = match(/#[^\n]*/y); if (found && CONTROL.test(found[0])) throw wrong("the comment has a control character.", "el comentario tiene un carácter de control."); };
  const lines = () => { do { match(/[ \t\n]*/y); if (text[at] !== "#") return; comment(); } while (at < text.length); };
  const endLine = () => { spaces(); comment(); if (at < text.length && text[at] !== "\n") throw unexpected(); };
  const table = (how) => { const out = Object.create(null); made.set(out, how); return out; };
  const isTable = (v) => typeof v === "object" && made.has(v) && !Array.isArray(v);

  function string(multi) {
    const mark = text[at], long = text.startsWith(mark.repeat(3), at), start = at;
    if (long && !multi) throw unexpected();
    at += long ? 3 : 1;
    if (long && text[at] === "\n") at++;
    let out = "";
    for (;;) {
      const c = text[at];
      if (c === undefined || (c === "\n" && !long)) { at = start; throw wrong("a quote never closes.", "hay unas comillas sin cerrar."); }
      if (c === mark) {
        if (!long) { at++; return out; }
        const run = match(mark === '"' ? /"{1,5}/y : /'{1,5}/y)[0].length;
        if (run >= 3) return out + mark.repeat(run - 3);
        out += mark.repeat(run);
      } else if (c === "\\" && mark === '"') {
        const code = match(/\\(?:u([\da-fA-F]{4})|U([\da-fA-F]{8}))/y), n = code && parseInt(code[1] || code[2], 16);
        if (code) { if (n > 0x10ffff || (n >= 0xd800 && n < 0xe000)) { at -= code[0].length; throw wrong(`${code[0]} is not a character.`, `${code[0]} no es un carácter.`); } out += String.fromCodePoint(n); } else if (long && match(/\\[ \t]*\n[ \t\n]*/y)) continue;
        else if (Object.hasOwn(ESCAPES, text[at + 1] ?? "x")) { out += ESCAPES[text[at + 1]]; at += 2; } else throw wrong(`${text.slice(at, at + 2)} is not a valid escape. In paths, use 'single quotes'.`, `${text.slice(at, at + 2)} no es un escape válido. En las rutas, usa 'comillas simples'.`);
      } else { if (CONTROL.test(c)) throw wrong("the text has a control character.", "el texto tiene un carácter de control."); out += c; at++; }
    }
  }
  function key() {
    const path = [];
    do { spaces(); const plain = match(/[\w-]+/y); if (plain) path.push(plain[0]); else if (text[at] === '"' || text[at] === "'") path.push(string(false)); else throw unexpected(); spaces(); } while (match(/\./y));
    return path;
  }
  function date() {
    const start = at, found = match(DATE);
    if (!found) return undefined;
    const [all, year, month, day, h1, m1, s1, zone, h2, m2, s2] = found, bad = () => { at = start; return wrong(`${all} is not a valid date or time.`, `${all} no es una fecha u hora válida.`); };
    if (year && (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > new Date(Date.UTC(2000 + (Number(year) % 400), Number(month), 0)).getUTCDate())) throw bad();
    if (Number(h1 ?? h2 ?? 0) > 23 || Number(m1 ?? m2 ?? 0) > 59 || Number(s1 ?? s2 ?? 0) > 60 || (zone?.length > 1 && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4)) > 59))) throw bad();
    return all;
  }
  function value() {
    const c = text[at], start = at;
    if (c === '"' || c === "'") return string(true);
    if (c === "[") {
      const out = [];
      for (at++; ;) { lines(); if (match(/\]/y)) return out; out.push(value()); lines(); if (!match(/,/y)) { if (match(/\]/y)) return out; throw unexpected(); } }
    }
    if (c === "{") {
      const out = table("inline");
      at++; spaces();
      if (!match(/\}/y)) for (;;) { pair(out); spaces(); if (match(/\}/y)) break; if (!match(/,/y)) throw unexpected(); }
      close(out);
      return out;
    }
    const when = date();
    if (when !== undefined) return when;
    const word = match(/[^\s,\]}#=]+/y)?.[0] ?? "";
    if (word === "true" || word === "false") return word === "true";
    if (/^[-+]?(?:0|[1-9](?:_?\d)*)$/.test(word)) return parseJson(word.replace(/[+_]/g, "").replace(/^-0$/, "0"));
    if (/^0(?:x[\da-fA-F](?:_?[\da-fA-F])*|o[0-7](?:_?[0-7])*|b[01](?:_?[01])*)$/.test(word)) return parseJson(String(BigInt(word.replaceAll("_", ""))));
    if (/^[-+]?(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][-+]?\d(?:_?\d)*)?$/.test(word)) return parseJson(word.replace(/_|^\+/g, ""));
    at = start;
    if (/^[-+]?(?:inf|nan)$/.test(word)) throw fail(`JSON has no way to write ${word}.`, `JSON no tiene forma de escribir ${word}.`);
    throw word && !/["'[{]/.test(word) ? wrong(`${word} is not a value. Text needs quotes.`, `${word} no es un valor. El texto lleva comillas.`) : unexpected();
  }
  // Inline tables are complete: nothing can be added to them, at any level.
  const close = (out) => { made.set(out, "inline"); for (const v of Object.values(out)) if (isTable(v)) close(v); };
  const twice = (path) => wrong(`${path.join(".")} is defined twice.`, `${path.join(".")} está definido dos veces.`);
  function pair(into) {
    const start = at, path = key();
    if (!match(/=/y)) throw unexpected();
    spaces();
    const v = value(), back = at;
    at = start;
    let here = into;
    for (const part of path.slice(0, -1)) {
      if (!(part in here)) here[part] = table("dotted");
      else if (!isTable(here[part]) || made.get(here[part]) !== "dotted") throw twice(path);
      here = here[part];
    }
    if (path.at(-1) in here) throw twice(path);
    here[path.at(-1)] = v;
    at = back;
  }
  function header() {
    const start = at, many = text.startsWith("[[", at);
    at += many ? 2 : 1;
    const path = key();
    if (!match(many ? /\]\]/y : /\]/y)) throw unexpected();
    const back = at;
    at = start;
    let here = root;
    for (const part of path.slice(0, -1)) {
      if (!(part in here)) here[part] = table("implicit");
      here = Array.isArray(here[part]) && made.has(here[part]) ? here[part].at(-1) : here[part];
      if (!isTable(here) || made.get(here) === "inline") throw twice(path);
    }
    const last = path.at(-1), old = here[last];
    let out = table("header");
    if (many) {
      if (old === undefined) { here[last] = [out]; made.set(here[last], "list"); } else if (Array.isArray(old) && made.has(old)) old.push(out); else throw twice(path);
    } else if (old === undefined) here[last] = out;
    else if (isTable(old) && made.get(old) === "implicit") { made.set(old, "header"); out = old; } else throw twice(path);
    at = back;
    return out;
  }

  let into = root;
  for (;;) {
    lines();
    if (at >= text.length) return root;
    if (text[at] === "[") into = header(); else pair(into);
    endLine();
  }
}

export default {
  name: { en: "TOML to JSON", es: "TOML a JSON" },
  about: { en: "Check a TOML file and read it as JSON", es: "Comprueba un archivo TOML y léelo como JSON" },
  category: "data",
  file: "data.json",
  fields: [{ id: "text", type: "textarea", label: { en: "TOML", es: "TOML" }, example: '[package]\nname = "tool"\nreleased = 2026-01-31\n\n[dependencies]\nserde = { version = "1.0", features = ["derive"] }\n\n[[bin]]\nname = "main"' }],
  run: ({ text }) => JSON.stringify(parseToml(text), null, 2),
};
