import { fail } from "./fail.js";
import { shape } from "./json-shape.js";
import { parseJson } from "./parse-json.js";

const kindsIn = (s) => s.kinds.size + !!s.items + !!s.fields;
const pascal = (text) => text.replace(/['’]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("").replace(/^(?=\p{N})/u, "Type");
const single = (name) => (/[^aeiou]ies$/.test(name) ? name.slice(0, -3) + "y" : /(ss|x|ch|sh)es$/.test(name) ? name.slice(0, -2) : /[^s]s$/.test(name) && !/(us|is)$/.test(name) ? name.slice(0, -1) : `${name}Item`);

export default {
  name: { en: "JSON to TypeScript", es: "JSON a TypeScript" },
  about: { en: "Write the TypeScript types of a JSON document", es: "Escribe los tipos de TypeScript de un JSON" },
  category: "data",
  file: "types.ts",
  fields: [
    { id: "text", type: "textarea", label: { en: "JSON", es: "JSON" }, example: '{"id":7,"name":"Ada","address":{"city":"London","zip":null},"posts":[{"title":"Hello","likes":3},{"title":"Bye"}]}' },
    { id: "root", type: "text", label: { en: "Name of the main type", es: "Nombre del tipo principal" }, value: "Root" },
  ],
  run({ text, root }) {
    const main = pascal(root);
    if (!main) throw fail("Type a name for the main type.", "Escribe un nombre para el tipo principal.");
    const names = new Set([main]), done = new Map(), out = [];
    const type = (s, name) => {
      const parts = [...s.kinds].filter((k) => k !== "null").map((k) => (k === "integer" ? "number" : k)).sort();
      if (s.fields) parts.push(declare(s.fields, name));
      if (s.items) { const item = type(s.items, single(name)); parts.push(kindsIn(s.items) > 1 ? `(${item})[]` : `${item}[]`); }
      if (s.kinds.has("null")) parts.push("null");
      return parts.join(" | ") || "unknown";
    };
    function declare(fields, name) {
      let free = name;
      for (let i = 2; names.has(free); i++) free = `${name}${i}`;
      names.add(free);
      const slot = out.push("") - 1; // Keeps each type before the ones it uses.
      const body = fields.map(({ key, optional, shape: s }) => `  ${/^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(key) ? key : JSON.stringify(key)}${optional ? "?" : ""}: ${type(s, pascal(key) || "Value")};`).join("\n");
      if (done.has(body)) { out[slot] = null; names.delete(free); return done.get(body); }
      done.set(body, free);
      out[slot] = `export interface ${free} {${body ? `\n${body}\n` : ""}}`;
      return free;
    }
    const s = shape([parseJson(text)]);
    if (s.fields) { names.delete(main); declare(s.fields, main); } else { const value = type(s, main); out.unshift(`export type ${main} = ${value};`); }
    return out.filter(Boolean).join("\n\n");
  },
};
