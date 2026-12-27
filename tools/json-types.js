import { fail } from "./fail.js";
import { withRepeated } from "./json-repeated.js";
import { shape } from "./json-shape.js";
import { parseJson } from "./parse-json.js";
import { same } from "./texts.js";

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

const isUnion = ({ kinds, items, fields }) => kinds.size + !!items + !!fields > 1;

// "blog post" as BlogPost
const toTypeName = (text) =>
  text
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join("")
    .replace(/^(?=\p{N})/u, "Type");

// The name of one of the items of a list, such as Post for Posts.
function singular(name) {
  if (/[^aeiou]ies$/.test(name)) return `${name.slice(0, -3)}y`;
  if (/(ss|x|ch|sh)es$/.test(name)) return name.slice(0, -2);
  if (/[^s]s$/.test(name) && !/(us|is)$/.test(name)) return name.slice(0, -1);
  return `${name}Item`;
}

// Writes the types of a shape, as json-shape.js gives it. Equal types are written once.
class TypeWriter {
  #names = new Set();
  #nameOfBody = new Map();
  #written = [];

  write(root, main) {
    if (root.fields) {
      this.#declare(root.fields, main);
    } else {
      this.#names.add(main);
      this.#written.unshift(`export type ${main} = ${this.#typeOf(root, main)};`);
    }
    return this.#written.filter(Boolean).join("\n\n");
  }

  // Writes an interface and returns its name.
  #declare(fields, wanted) {
    const name = this.#freeName(wanted);
    this.#names.add(name);
    // Keeps each type before the ones it uses.
    const place = this.#written.push("") - 1;
    const body = fields.map((field) => this.#writeField(field)).join("");
    if (this.#nameOfBody.has(body)) {
      this.#names.delete(name);
      return this.#nameOfBody.get(body);
    }
    this.#nameOfBody.set(body, name);
    this.#written[place] = `export interface ${name} {${body && `\n${body}`}}`;
    return name;
  }

  #writeField({ key, optional, shape }) {
    const name = IDENTIFIER.test(key) ? key : JSON.stringify(key);
    return `  ${name}${optional ? "?" : ""}: ${this.#typeOf(shape, toTypeName(key) || "Value")};\n`;
  }

  #typeOf(shape, name) {
    const kinds = [...shape.kinds].filter((kind) => kind !== "null");
    const parts = kinds.map((kind) => (kind === "integer" ? "number" : kind)).sort();
    if (shape.fields) parts.push(this.#declare(shape.fields, name));
    if (shape.items) {
      const item = this.#typeOf(shape.items, singular(name));
      parts.push(isUnion(shape.items) ? `(${item})[]` : `${item}[]`);
    }
    if (shape.kinds.has("null")) parts.push("null");
    return parts.join(" | ") || "unknown";
  }

  #freeName(wanted) {
    let name = wanted;
    for (let i = 2; this.#names.has(name); i++) name = `${wanted}${i}`;
    return name;
  }
}

export default {
  name: { en: "JSON to TypeScript", es: "JSON a TypeScript" },
  about: {
    en: "Write the TypeScript types of a JSON document",
    es: "Escribe los tipos de TypeScript de un JSON",
  },
  category: "data",
  file: "types.ts",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "JSON", es: "JSON" },
      example: JSON.stringify({
        id: 7,
        name: "Ada",
        address: { city: "London", zip: null },
        posts: [{ title: "Hello", likes: 3 }, { title: "Bye" }],
      }),
    },
    {
      id: "root",
      type: "text",
      label: { en: "Name of the main type", es: "Nombre del tipo principal" },
      value: "Root",
    },
  ],

  run({ text, root }, lang) {
    const main = toTypeName(root);
    if (!main) throw fail("Type a name for the main type.", "Escribe un nombre para el tipo principal.");
    const value = new TypeWriter().write(shape([parseJson(text)]), main);
    return withRepeated({ label: same("TypeScript"), value, file: "types.ts" }, text, lang);
  },
};
