import { fail } from "./fail.js";
import { findRepeated, noteRepeated, toLines } from "./json-repeated.js";
import { ordered } from "./key-order.js";
import { isRecord, looksLikeJson, parseJson } from "./parse-json.js";

const KEY = /^[\w.-]+$/;

const HEAD = /^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*=[ \t]*/;
const ESCAPES = { n: "\n", r: "\r", t: "\t" };

const decode = (text) => text.replace(/\\([nrt"\\$])/g, (_, letter) => ESCAPES[letter] || letter);

// Returns the variables of a .env file, as a map, and those that it has more than once.
function read(source) {
  const variables = new Map();
  const repeated = [];
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let at = 0;
  const wrong = () => {
    const line = text.slice(0, at).split("\n").length;
    return fail(`Line ${line} is not like NAME=value.`, `La línea ${line} no es del tipo NOMBRE=valor.`);
  };
  const lineFrom = (start) => /^[^\n]*/.exec(text.slice(start))[0];

  // A value in quotes, which can have several lines. Moves after its last line.
  function quoted(name, start) {
    const quote = text[start];
    const hasEscapes = quote === '"';
    let end = start + 1;
    while (end < text.length && text[end] !== quote) end += hasEscapes && text[end] === "\\" ? 2 : 1;
    if (end >= text.length) {
      throw fail(`The quotes that open in ${name} never close.`, `Las comillas que se abren en ${name} no se cierran.`);
    }
    const rest = lineFrom(end + 1);
    if (!/^\s*(#.*)?$/.test(rest)) throw wrong();
    const value = text.slice(start + 1, end);
    at = end + 1 + rest.length + 1;
    return hasEscapes ? decode(value) : value;
  }

  while (at < text.length) {
    const line = lineFrom(at);
    if (/^\s*(#|$)/.test(line)) {
      at += line.length + 1;
      continue;
    }
    const [head, name] = HEAD.exec(line) || [];
    if (!head) throw wrong();
    if (variables.has(name)) repeated.push({ key: name, at });
    const start = at + head.length;
    if (/["'`]/.test(line[head.length])) {
      variables.set(name, quoted(name, start));
    } else {
      const value = line.slice(head.length).replace(/(^|\s)#.*$/, "");
      variables.set(name, value.trim());
      at += line.length + 1;
    }
  }
  return { variables, repeated: toLines(text, repeated) };
}

function toText(value) {
  if (value === null) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function writeVariable([key, found]) {
  if (!KEY.test(key)) {
    throw fail(`"${key}" cannot be a variable name.`, `«${key}» no puede ser el nombre de una variable.`);
  }
  const value = toText(found);
  if (/^[\w.:/@%+,=-]*$/.test(value)) return `${key}=${value}`;
  // Single quotes keep everything as it is, "$" included.
  if (!/['\n\r]/.test(value)) return `${key}='${value}'`;
  const escaped = value
    .replace(/[\\"$]/g, "\\$&")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");
  return `${key}="${escaped}"`;
}

function write(text) {
  const data = parseJson(text);
  if (!isRecord(data)) {
    throw fail(
      'The JSON has to be an object, such as {"PORT": 80}.',
      'El JSON tiene que ser un objeto, como {"PORT": 80}.',
    );
  }
  return Object.entries(data).map(writeVariable).join("\n");
}

export default {
  name: { en: ".env and JSON", es: ".env y JSON" },
  about: {
    en: "Turn a .env file into JSON, or JSON into a .env file",
    es: "Pasa un archivo .env a JSON, o un JSON a .env",
  },
  category: "data",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: ".env or JSON", es: ".env o JSON" },
      example: "# Server\nPORT=3000\nexport NAME=\"Ada Lovelace\"\nGREETING='Hi, $USER' # not replaced",
    },
    {
      id: "to",
      type: "select",
      label: { en: "Convert to", es: "Convertir a" },
      options: {
        auto: { en: "Automatic", es: "Automático" },
        json: { en: "JSON", es: "JSON" },
        env: { en: ".env", es: ".env" },
      },
    },
  ],

  run({ text, to }, lang) {
    const isToEnv = to === "auto" ? looksLikeJson(text) : to === "env";
    if (isToEnv) {
      const result = { label: { en: ".env", es: ".env" }, value: write(text), file: "variables.env" };
      return [result, ...noteRepeated(findRepeated(text), lang)];
    }
    const { variables, repeated } = read(text);
    return [
      {
        label: { en: "JSON", es: "JSON" },
        value: JSON.stringify(ordered(variables), null, 2),
        file: "env.json",
      },
      ...noteRepeated(repeated, lang),
    ];
  },
};
