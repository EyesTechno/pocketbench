import { firstValue } from "../tools/first-value.js";
import * as all from "../tools/index.js";
import { search } from "../tools/search.js";

// Tools that stay on the page, and why.
export const LEFT_OUT = {
  bezier: "its point is to watch the movement",
  crop: "it needs a file, and a screen to choose the part",
  documents: "it is a page of its own, and unbinary has its own MCP server",
  favicon: "it needs a file, and a browser to open it",
  fileHash: "it needs a file, and this server reads none",
  htmlToMarkdown: "it needs a browser to read the HTML",
  imageBase64: "it needs a file, and this server reads none",
  imageColors: "it needs a file, and a screen to point at it",
  imageConvert: "it needs a file, and a browser to open it",
  imagesPdf: "it needs files, and a browser to open them",
  keyPair: "a private key should not go through a client",
  lorem: "a client writes filler text on its own",
  pdfPages: "it needs files, and this server reads none",
  photoData: "it needs a file, and this server reads none",
  qrRead: "it needs a file, and a browser to open it",
  svg: "it needs a browser to check the image and show it",
};

export const tools = Object.fromEntries(Object.entries(all).filter(([id]) => !Object.hasOwn(LEFT_OUT, id)));

// What the page shows by itself and a client has to be told, by tool and field.
const ZONE = "IANA name, such as Europe/Madrid or UTC";

const HELP = {
  cron: { zone: "utc, or local for the time zone of the computer where this server runs" },
  timezones: {
    when: "Date and time on the clock of `from`, as YYYY-MM-DDTHH:MM without an offset",
    from: `Time zone of that date. ${ZONE}`,
    to: `Time zone to convert to. ${ZONE}`,
  },
};

// The page starts these with a guess or a sample, which here would go unnoticed.
const ASK = {
  clamp: ["low", "high"],
  gzip: ["text"],
  ratio: ["width", "height"],
  timezones: ["from", "to"],
  transfer: ["size", "unit", "speed", "rate"],
};

const MOST_OPTIONS = 20;
const LONGEST_EXAMPLE = 120;

const isOptional = (id, field) => /\(optional\b/.test(field.label.en) || (id === "cors" && field.id === "request");

// A list of options that is too long to send. Only the time zones have one.
const isOpen = (field) => field.type === "select" && Object.keys(field.options).length > MOST_OPTIONS;

function typeOf(field) {
  if (field.type === "checkbox") return "boolean";
  return field.type === "number" ? "number" : "string";
}

function helpOf(id, field) {
  const help = HELP[id]?.[field.id];
  if (help) return help;
  const label = field.label.en;
  if (field.type === "country") return `${label}, as its ISO code of two letters`;
  if (field.exact) return `${label.replace(/ \(.*\)$/, "")}, used exactly as it comes`;
  return field.type === "date" ? `${label}, as YYYY-MM-DD` : label;
}

function optionsOf(field) {
  if (field.type === "country") return field.countries.toSorted();
  return field.type === "select" && !isOpen(field) ? Object.keys(field.options) : undefined;
}

// The inputs of a tool, as a client has to know them.
export function inputs(id) {
  // A tool can take a file or a text, and this server reads no files.
  const fields = tools[id].fields.filter(({ type }) => type !== "file");
  return fields.map((field) => {
    const options = optionsOf(field);
    const mustAsk = !!ASK[id]?.includes(field.id);
    const required = mustAsk || ("example" in field && !field.when && !isOptional(id, field));
    return {
      name: field.id,
      required,
      options,
      field,
      type: typeOf(field),
      help: helpOf(id, field),
      value: required ? undefined : firstValue(field),
    };
  });
}

// The names alone, as in "semver(text, range?)".
export function signature(id) {
  const names = inputs(id).map(({ name, required }) => (required ? name : `${name}?`));
  return `${id}(${names.join(", ")})`;
}

const hasValue = (value) => value !== undefined && value !== "";

function propertySchema({ type, options, help, value, field }) {
  const schema = { type, description: help };
  if (options) schema.enum = options;
  if (hasValue(value)) schema.default = type === "number" ? Number(value) : value;
  if (type === "number" && "min" in field) schema.minimum = field.min;
  if (type === "number" && "max" in field) schema.maximum = field.max;
  return schema;
}

export function inputSchema(id) {
  const list = inputs(id);
  return {
    type: "object",
    additionalProperties: false,
    required: list.filter(({ required }) => required).map(({ name }) => name),
    properties: Object.fromEntries(list.map((input) => [input.name, propertySchema(input)])),
  };
}

const quoteAll = (texts) => texts.map((text) => JSON.stringify(text)).join(" ");

function describeInput({ name, type, required, options, help, value, field }) {
  const notes = [type, required ? "required" : "optional"];
  if (options) notes.push(`one of ${quoteAll(options)}`);
  if (hasValue(value)) notes.push(`default ${JSON.stringify(value)}`);
  const line = `- ${name} (${notes.join(", ")}): ${help}`;
  const example = field.example === undefined ? "" : JSON.stringify(field.example);
  return example && example.length <= LONGEST_EXAMPLE ? `${line}. Example: ${example}` : line;
}

export function describe(id) {
  const { name, about } = tools[id];
  return [`${id}: ${name.en}. ${about.en}.`, ...inputs(id).map(describeInput)].join("\n");
}

function isZone(name) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

// JavaScript reads 30 February as 2 March.
function isRealDate(text) {
  const day = text.slice(0, 10);
  const time = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(day);
}

const isDate = (text) => /^\d{4}-\d\d-\d\d$/.test(text) && isRealDate(text);
const isDateAndTime = (text) => /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(text) && isRealDate(text);

function readNumber({ field }, given, wrong) {
  const number = typeof given === "string" && given.trim() ? Number(given) : given;
  if (typeof number !== "number" || !Number.isFinite(number)) throw wrong("must be a number.");
  if (number < field.min || number > field.max) {
    const range = field.max === undefined ? `${field.min} or more` : `from ${field.min} to ${field.max}`;
    throw wrong(`must be ${range}.`);
  }
  return String(number);
}

function explainNotText(given) {
  if (typeof given === "number") return ", in quotes, so that no digit is lost";
  return given && typeof given === "object" ? ": write the whole document inside one string" : "";
}

function suggestZones({ options }, text) {
  const part = text.trim().toLowerCase().replace(/\s+/g, "_");
  const near = part ? Object.keys(options).filter((zone) => zone.toLowerCase().includes(part)) : [];
  return near.length ? ` Did you mean ${near.slice(0, 5).join(", ")}?` : "";
}

function readText({ options, field }, given, wrong) {
  // 1700000000 is fine for a timestamp, but a long number has already lost its last digits.
  const written = Number.isSafeInteger(given) ? String(given) : given;
  // Countries used to be in small letters.
  const text = field.type === "country" && typeof written === "string" ? written.toUpperCase() : written;
  if (typeof text !== "string") throw wrong(`must be a string${explainNotText(text)}.`);
  if (options && !options.includes(text)) throw wrong(`must be one of: ${quoteAll(options)}.`);
  if (isOpen(field) && !isZone(text)) {
    throw wrong(`must be an IANA time zone such as Europe/Madrid.${suggestZones(field, text)}`);
  }
  if (field.type === "date" && !isDate(text)) throw wrong("must be a real date, as YYYY-MM-DD.");
  if (field.type === "datetime-local" && !isDateAndTime(text)) {
    throw wrong("must be a real date and time, as YYYY-MM-DDTHH:MM, without Z or an offset.");
  }
  return field.type === "textarea" && !field.exact ? text.replace(/\r\n?/g, "\n") : text;
}

// A browser only lets good values through. Here they are checked, and changed as its fields do.
function read(input, given) {
  const wrong = (what) => new Error(`"${input.name}" ${what}`);
  if (input.type === "number") return readNumber(input, given, wrong);
  if (input.type === "string") return readText(input, given, wrong);
  if (typeof given !== "boolean") throw wrong("must be true or false.");
  return given;
}

function checkNames(list, given) {
  const names = list.map(({ name }) => name);
  const unknown = Object.keys(given).filter((name) => !names.includes(name));
  if (unknown.length) {
    const shown = unknown.slice(0, 5).map((name) => JSON.stringify(name.slice(0, 50)));
    throw new Error(`There is no input called ${shown.join(", ")}.`);
  }
  const missing = list.filter(({ name, required }) => required && given[name] === undefined);
  if (missing.length) throw new Error(`Missing: ${missing.map(({ name }) => name).join(", ")}.`);
}

// Turns what a client sends into the values that the tool gets on the page.
export function values(id, given) {
  const list = inputs(id);
  try {
    checkNames(list, given);
    const entries = list.map((input) => {
      const value = given[input.name];
      return [input.name, value === undefined ? input.value : read(input, value)];
    });
    return Object.fromEntries(entries);
  } catch (error) {
    throw new Error(`${error.message}\n\n${describe(id)}`);
  }
}

const COMMON = new Set(
  (
    "a an and any are as at be by can do does for from get how i if in into is it its me my of on or that the " +
    "then this to use what when where which why will with you your al como con cual cuando de del desde donde " +
    "el en es esta este la las lo los mi para por que se si sin su un una y"
  ).split(" "),
);

function wordsOf(text) {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}.+-]*/gu) || [];
  return new Set(words.map((word) => word.replace(/[.+-]+$/, "").toLowerCase()));
}

// "hashes" also finds "hash".
function searchWord(word) {
  for (let cut = 0; cut < 3; cut++) {
    const start = word.slice(0, word.length - cut);
    if (cut && start.length <= 3) return [];
    const found = search(tools, start, "en");
    if (found.length) return found;
  }
  return [];
}

// The search of the page wants every word. A client writes a sentence, so here each word votes, and rare ones count
// more.
export function find(need, limit) {
  const total = Object.keys(tools).length;
  const votes = new Map();
  for (const word of wordsOf(need)) {
    if (COMMON.has(word)) continue;
    const found = searchWord(word);
    const weight = Math.log(total / found.length);
    for (const [i, id] of found.entries()) votes.set(id, (votes.get(id) || 0) + weight * (1 + 1 / (i + 1)));
  }
  return [...votes]
    .filter(([, points]) => points > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([id]) => id);
}
