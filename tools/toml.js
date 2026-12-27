import { fail } from "./fail.js";
import { newOrdered } from "./key-order.js";
import { parseJson } from "./parse-json.js";

const ESCAPES = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" };
// "\u00e9" or "\U0001f600"
const UNICODE_ESCAPE = /\\(?:u([\da-fA-F]{4})|U([\da-fA-F]{8}))/y;
const LAST_CHARACTER = 0x10ffff;
const CONTROL = /[\0-\x08\x0b-\x1f\x7f]/;

const DAY = /(\d{4})-(\d\d)-(\d\d)/.source;
const TIME = /(\d\d):(\d\d):(\d\d)(?:\.\d+)?/.source;
const ZONE = /([Zz]|[-+]\d\d:\d\d)/.source;
// "2026-01-31", "07:32:00" or "2026-01-31T07:32:00Z"
const DATE = new RegExp(`${DAY}(?:[Tt ]${TIME}${ZONE}?)?|${TIME}`, "y");

const INTEGER = /^[-+]?(?:0|[1-9](?:_?\d)*)$/;
const OTHER_BASE = /^0(?:x[\da-fA-F](?:_?[\da-fA-F])*|o[0-7](?:_?[0-7])*|b[01](?:_?[01])*)$/;
const DECIMAL = /^[-+]?(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][-+]?\d(?:_?\d)*)?$/;

// The number that a word means, or undefined.
function readNumber(word) {
  if (INTEGER.test(word)) return parseJson(word.replace(/[+_]/g, "").replace(/^-0$/, "0"));
  if (OTHER_BASE.test(word)) return parseJson(String(BigInt(word.replaceAll("_", ""))));
  if (DECIMAL.test(word)) return parseJson(word.replace(/_|^\+/g, ""));
}

function isRealDay(year, month, day) {
  // The calendar repeats every 400 years, and Date.UTC takes the first ones for those of the twentieth century.
  const days = new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate();
  return month >= 1 && month <= 12 && day >= 1 && day <= days;
}

const isRealTime = (hours, minutes, seconds) => hours <= 23 && minutes <= 59 && seconds <= 60;

function isRealZone(zone) {
  if (/^z$/i.test(zone)) return true;
  const [hours, minutes] = zone.slice(1).split(":").map(Number);
  return hours <= 23 && minutes <= 59;
}

// Reads TOML 1.0. Dates have no equivalent in JSON and stay as text.
function parseToml(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  let at = 0;
  // How each table was made decides what can be added to it later.
  const made = new WeakMap();
  const root = newOrdered();
  const wrongAt = (place, en, es) => {
    const line = text.slice(0, place).split("\n").length;
    return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`);
  };
  const wrong = (en, es) => wrongAt(at, en, es);
  const unexpected = () => {
    const seen = text.slice(at, at + 20).split("\n")[0];
    if (seen) return wrong(`unexpected text: ${seen}`, `texto inesperado: ${seen}`);
    return wrong("something is missing at the end of the line.", "falta algo al final de la línea.");
  };
  const match = (regex) => {
    regex.lastIndex = at;
    const found = regex.exec(text);
    if (found) at += found[0].length;
    return found;
  };
  const take = (part) => {
    if (!text.startsWith(part, at)) return false;
    at += part.length;
    return true;
  };
  const need = (part) => {
    if (!take(part)) throw unexpected();
  };
  const skipSpaces = () => match(/[ \t]*/y);
  const skipComment = () => {
    const found = match(/#[^\n]*/y);
    if (found && CONTROL.test(found[0])) {
      throw wrong("the comment has a control character.", "el comentario tiene un carácter de control.");
    }
  };
  const skipLines = () => {
    do {
      match(/[ \t\n]*/y);
      if (text[at] !== "#") return;
      skipComment();
    } while (at < text.length);
  };
  const endLine = () => {
    skipSpaces();
    skipComment();
    if (at < text.length && text[at] !== "\n") throw unexpected();
  };
  const table = (how) => {
    const created = newOrdered();
    made.set(created, how);
    return created;
  };
  const isTable = (found) => typeof found === "object" && made.has(found) && !Array.isArray(found);
  const isTableList = (found) => Array.isArray(found) && made.has(found);

  // What a backslash and the characters after it mean.
  function escaped(isLong) {
    const start = at;
    const [written, ...digits] = match(UNICODE_ESCAPE) || [];
    if (written) {
      const code = parseInt(digits.find(Boolean), 16);
      const isHalf = code >= 0xd800 && code < 0xe000;
      if (code <= LAST_CHARACTER && !isHalf) return String.fromCodePoint(code);
      throw wrongAt(start, `${written} is not a character.`, `${written} no es un carácter.`);
    }
    // At the end of a line, it joins the next one.
    if (isLong && match(/\\[ \t]*\n[ \t\n]*/y)) return "";
    const next = text[at + 1] ?? "";
    if (!Object.hasOwn(ESCAPES, next)) {
      throw wrong(
        `\\${next} is not a valid escape. In paths, use 'single quotes'.`,
        `\\${next} no es un escape válido. En las rutas, usa 'comillas simples'.`,
      );
    }
    at += 2;
    return ESCAPES[next];
  }

  // A text in quotes, or in three of them if it can have several lines.
  function string(canBeLong) {
    const start = at;
    const quote = text[at];
    const isLong = text.startsWith(quote.repeat(3), at);
    if (isLong && !canBeLong) throw unexpected();
    at += isLong ? 3 : 1;
    if (isLong) take("\n");
    let value = "";
    for (;;) {
      const character = text[at];
      if (character === undefined || (character === "\n" && !isLong)) {
        throw wrongAt(start, "a quote never closes.", "hay unas comillas sin cerrar.");
      }
      if (character === quote && !isLong) {
        at++;
        return value;
      }
      if (character === quote) {
        // Up to two quotes can be next to the three that close.
        const count = match(quote === '"' ? /"{1,5}/y : /'{1,5}/y)[0].length;
        if (count >= 3) return value + quote.repeat(count - 3);
        value += quote.repeat(count);
      } else if (character === "\\" && quote === '"') {
        value += escaped(isLong);
      } else {
        if (CONTROL.test(character)) {
          throw wrong("the text has a control character.", "el texto tiene un carácter de control.");
        }
        value += character;
        at++;
      }
    }
  }

  // The parts of a key such as servers."my server".port
  function key() {
    const path = [];
    do {
      skipSpaces();
      const plain = match(/[\w-]+/y);
      if (plain) path.push(plain[0]);
      else if (text[at] === '"' || text[at] === "'") path.push(string(false));
      else throw unexpected();
      skipSpaces();
    } while (take("."));
    return path;
  }

  function date() {
    const start = at;
    const found = match(DATE);
    if (!found) return undefined;
    const [written, year, month, day, ...rest] = found;
    const [hours, minutes, seconds, zone, ...alone] = rest;
    const time = hours ? [hours, minutes, seconds] : alone;
    const isReal =
      (!year || isRealDay(Number(year), Number(month), Number(day))) &&
      (!time[0] || isRealTime(...time.map(Number))) &&
      (!zone || isRealZone(zone));
    if (isReal) return written;
    throw wrongAt(start, `${written} is not a valid date or time.`, `${written} no es una fecha u hora válida.`);
  }

  function array() {
    const list = [];
    need("[");
    for (;;) {
      skipLines();
      if (take("]")) return list;
      list.push(value());
      skipLines();
      if (take("]")) return list;
      need(",");
    }
  }

  function inlineTable() {
    const created = table("inline");
    need("{");
    skipSpaces();
    if (!take("}")) {
      for (;;) {
        pair(created);
        skipSpaces();
        if (take("}")) break;
        need(",");
      }
    }
    close(created);
    return created;
  }

  function value() {
    const first = text[at];
    if (first === '"' || first === "'") return string(true);
    if (first === "[") return array();
    if (first === "{") return inlineTable();
    const moment = date();
    if (moment !== undefined) return moment;
    const start = at;
    const word = match(/[^\s,\]}#=]+/y)?.[0] ?? "";
    if (word === "true" || word === "false") return word === "true";
    const number = readNumber(word);
    if (number !== undefined) return number;
    at = start;
    if (/^[-+]?(?:inf|nan)$/.test(word)) {
      throw fail(`JSON has no way to write ${word}.`, `JSON no tiene forma de escribir ${word}.`);
    }
    if (!word || /["'[{]/.test(word)) throw unexpected();
    throw wrong(`${word} is not a value. Text needs quotes.`, `${word} no es un valor. El texto lleva comillas.`);
  }

  // Inline tables are complete: nothing can be added to them, at any level.
  function close(created) {
    made.set(created, "inline");
    Object.values(created).filter(isTable).forEach(close);
  }

  const definedTwice = (start, path) => {
    const name = path.join(".");
    return wrongAt(start, `${name} is defined twice.`, `${name} está definido dos veces.`);
  };

  // Reads "key = value" and puts it in a table.
  function pair(into) {
    const start = at;
    const path = key();
    need("=");
    skipSpaces();
    const found = value();
    let here = into;
    for (const part of path.slice(0, -1)) {
      if (!(part in here)) here[part] = table("dotted");
      else if (!isTable(here[part]) || made.get(here[part]) !== "dotted") throw definedTwice(start, path);
      here = here[part];
    }
    const last = path.at(-1);
    if (last in here) throw definedTwice(start, path);
    here[last] = found;
  }

  // Reads [table] or [[list of tables]] and returns the table where the next pairs go.
  function header() {
    const start = at;
    const isList = take("[[");
    if (!isList) need("[");
    const path = key();
    need(isList ? "]]" : "]");
    let here = root;
    for (const part of path.slice(0, -1)) {
      if (!(part in here)) here[part] = table("implicit");
      here = isTableList(here[part]) ? here[part].at(-1) : here[part];
      if (!isTable(here) || made.get(here) === "inline") throw definedTwice(start, path);
    }
    const last = path.at(-1);
    const old = here[last];
    // [a.b] creates "a", which can still have its own header later.
    if (!isList && isTable(old) && made.get(old) === "implicit") {
      made.set(old, "header");
      return old;
    }
    if (old !== undefined && !(isList && isTableList(old))) throw definedTwice(start, path);
    const created = table("header");
    if (!isList) {
      here[last] = created;
    } else if (old) {
      old.push(created);
    } else {
      here[last] = [created];
      made.set(here[last], "list");
    }
    return created;
  }

  let into = root;
  for (;;) {
    skipLines();
    if (at >= text.length) return root;
    if (text[at] === "[") into = header();
    else pair(into);
    endLine();
  }
}

export default {
  name: { en: "TOML to JSON", es: "TOML a JSON" },
  about: {
    en: "Check a TOML file and read it as JSON",
    es: "Comprueba un archivo TOML y léelo como JSON",
  },
  category: "data",
  file: "data.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "TOML", es: "TOML" },
      example:
        '[package]\nname = "tool"\nreleased = 2026-01-31\n\n[dependencies]\nserde = { version = "1.0", ' +
        'features = ["derive"] }\n\n[[bin]]\nname = "main"',
    },
  ],

  run: ({ text }) => JSON.stringify(parseToml(text), null, 2),
};
