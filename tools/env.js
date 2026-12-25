import { fail } from "./fail.js";

const KEY = /^[\w.-]+$/;

function read(text) {
  const out = new Map(), src = text.replace(/\r\n?/g, "\n");
  let at = 0;
  const bad = () => { const line = src.slice(0, at).split("\n").length; return fail(`Line ${line} is not like NAME=value.`, `La línea ${line} no es del tipo NOMBRE=valor.`); };
  while (at < src.length) {
    const end = src.indexOf("\n", at) < 0 ? src.length : src.indexOf("\n", at), line = src.slice(at, end);
    if (/^\s*(#|$)/.test(line)) { at = end + 1; continue; }
    const head = /^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*=[ \t]*/.exec(line);
    if (!head) throw bad();
    const from = at + head[0].length, quote = src[from];
    if (quote === '"' || quote === "'" || quote === "`") {
      let close = from + 1;
      while (close < src.length && src[close] !== quote) close += quote === '"' && src[close] === "\\" ? 2 : 1;
      if (close >= src.length) throw fail(`The quotes that open in ${head[1]} never close.`, `Las comillas que se abren en ${head[1]} no se cierran.`);
      const value = src.slice(from + 1, close), rest = /^[^\n]*/.exec(src.slice(close + 1))[0];
      if (!/^\s*(#.*)?$/.test(rest)) throw bad();
      out.set(head[1], quote === '"' ? value.replace(/\\([nrt"\\$])/g, (_, c) => ({ n: "\n", r: "\r", t: "\t" })[c] || c) : value);
      at = close + 1 + rest.length + 1;
    } else { out.set(head[1], line.slice(head[0].length).replace(/(^|\s)#.*$/, "").trim()); at = end + 1; }
  }
  return out;
}

function write(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw fail(`Not valid JSON: ${e.message}`, `No es un JSON válido: ${e.message}`); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw fail('The JSON has to be an object, such as {"PORT": 80}.', 'El JSON tiene que ser un objeto, como {"PORT": 80}.');
  return Object.entries(data).map(([key, v]) => {
    if (!KEY.test(key)) throw fail(`"${key}" cannot be a variable name.`, `«${key}» no puede ser el nombre de una variable.`);
    const value = v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[\w.:/@%+,=-]*$/.test(value)) return `${key}=${value}`;
    // Single quotes keep everything as it is, "$" included.
    if (!/['\n\r]/.test(value)) return `${key}='${value}'`;
    return `${key}="${value.replace(/[\\"$]/g, "\\$&").replace(/\n/g, "\\n").replace(/\r/g, "\\r")}"`;
  }).join("\n");
}

export default {
  name: { en: ".env and JSON", es: ".env y JSON" },
  about: { en: "Turn a .env file into JSON, or JSON into a .env file", es: "Pasa un archivo .env a JSON, o un JSON a .env" },
  category: "data",
  fields: [
    { id: "text", type: "textarea", label: { en: ".env or JSON", es: ".env o JSON" }, example: '# Server\nPORT=3000\nexport NAME="Ada Lovelace"\nGREETING=\'Hi, $USER\' # not replaced' },
    { id: "to", type: "select", label: { en: "Convert to", es: "Convertir a" }, options: { json: { en: "JSON", es: "JSON" }, env: { en: ".env", es: ".env" } } },
  ],
  run({ text, to }) {
    if (to === "env") return [{ label: { en: ".env", es: ".env" }, value: write(text), file: "variables.env" }];
    return [{ label: { en: "JSON", es: "JSON" }, value: JSON.stringify(Object.fromEntries(read(text)), null, 2), file: "env.json" }];
  },
};
