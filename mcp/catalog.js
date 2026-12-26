import * as all from "../tools/index.js";
import { search } from "../tools/search.js";

// Tools that stay on the page, and why.
export const LEFT_OUT = {
  bezier: "its point is to watch the movement",
  documents: "it is a page of its own, and unbinary has its own MCP server",
  favicon: "it needs a file, and a browser to open it",
  fileHash: "it needs a file, and this server reads none",
  imageBase64: "it needs a file, and this server reads none",
  imageColors: "it needs a file, and a screen to point at it",
  imageConvert: "it needs a file, and a browser to open it",
  imagesPdf: "it needs files, and a browser to open them",
  lorem: "a client writes filler text on its own",
  photoData: "it needs a file, and this server reads none",
  qrRead: "it needs a file, and a browser to open it",
  svg: "it needs a browser to check the image and show it",
};
export const tools = Object.fromEntries(Object.entries(all).filter(([id]) => !Object.hasOwn(LEFT_OUT, id)));

// What the page shows by itself and a client has to be told, by tool and field.
const ZONE = "IANA name, such as Europe/Madrid or UTC";
const HELP = {
  cron: { zone: "utc, or local for the time zone of the computer where this server runs" },
  timezones: { when: "Date and time on the clock of `from`, as YYYY-MM-DDTHH:MM without an offset", from: `Time zone of that date. ${ZONE}`, to: `Time zone to convert to. ${ZONE}` },
};
// The page starts these with a guess or a sample, which here would go unnoticed.
const ASK = { clamp: ["low", "high"], ratio: ["width", "height"], timezones: ["from", "to"], transfer: ["size", "unit", "speed", "rate"] };
const optional = (id, field, label) => /\(optional\)/.test(label) || (id === "cors" && field.id === "request");

const isZone = (name) => { try { new Intl.DateTimeFormat("en", { timeZone: name }); return true; } catch { return false; } };
const open = (field) => field.type === "select" && Object.keys(field.options).length > 20;

// The inputs of a tool, as a client has to know them.
export function inputs(id) {
  return tools[id].fields.map((field) => {
    const label = field.exact ? `${field.label.en.replace(/ \(.*\)$/, "")}, used exactly as it comes` : field.label.en;
    const options = field.type === "select" && !open(field) ? Object.keys(field.options) : undefined;
    const required = !!ASK[id]?.includes(field.id) || ("example" in field && !field.when && !optional(id, field, label));
    const byDefault = field.value ?? (field.type === "checkbox" ? false : options ? options[0] : "");
    return {
      name: field.id, required, options, field,
      type: field.type === "checkbox" ? "boolean" : field.type === "number" ? "number" : "string",
      help: HELP[id]?.[field.id] || (field.type === "date" ? `${label}, as YYYY-MM-DD` : label),
      value: required ? undefined : byDefault,
    };
  });
}

// The names alone, as in "semver(text, range?)".
export const signature = (id) => `${id}(${inputs(id).map(({ name, required }) => name + (required ? "" : "?")).join(", ")})`;

export function inputSchema(id) {
  const list = inputs(id);
  return {
    type: "object", additionalProperties: false, required: list.filter((i) => i.required).map((i) => i.name),
    properties: Object.fromEntries(list.map(({ name, type, options, help, value, field }) => [name, {
      type, description: help, ...(options && { enum: options }), ...(value !== undefined && value !== "" && { default: type === "number" ? Number(value) : value }),
      ...(type === "number" && { ...("min" in field && { minimum: field.min }), ...("max" in field && { maximum: field.max }) }),
    }])),
  };
}

export function describe(id) {
  const tool = tools[id];
  return [`${id}: ${tool.name.en}. ${tool.about.en}.`, ...inputs(id).map(({ name, type, required, options, help, value, field }) => {
    const example = field.example !== undefined && JSON.stringify(field.example);
    const notes = [type, required ? "required" : "optional", options && `one of ${options.map((o) => JSON.stringify(o)).join(" ")}`, value !== undefined && value !== "" && `default ${JSON.stringify(value)}`].filter(Boolean);
    return `- ${name} (${notes.join(", ")}): ${help}${example && example.length <= 120 ? `. Example: ${example}` : ""}`;
  })].join("\n");
}

const realDate = (text) => { const day = text.slice(0, 10), t = Date.parse(`${day}T00:00:00Z`); return !Number.isNaN(t) && new Date(t).toISOString().startsWith(day); };

// A browser only lets good values through. Here they are checked, and changed as its fields do.
function read({ name, type, options, field }, value) {
  const bad = (what) => new Error(`"${name}" ${what}`);
  if (type === "boolean") { if (typeof value !== "boolean") throw bad("must be true or false."); return value; }
  if (type === "number") {
    const n = typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof n !== "number" || !Number.isFinite(n)) throw bad("must be a number.");
    if (n < field.min || n > field.max) throw bad(`must be ${field.max === undefined ? `${field.min} or more` : `from ${field.min} to ${field.max}`}.`);
    return String(n);
  }
  // 1700000000 is fine for a timestamp, but a long number has already lost its last digits.
  if (Number.isSafeInteger(value)) value = String(value);
  if (typeof value !== "string") throw bad(`must be a string${typeof value === "number" ? ", in quotes, so that no digit is lost" : value && typeof value === "object" ? ": write the whole document inside one string" : ""}.`);
  if (options && !options.includes(value)) throw bad(`must be one of: ${options.map((o) => JSON.stringify(o)).join(" ")}.`);
  if (open(field) && !isZone(value)) {
    const near = Object.keys(field.options).filter((o) => o.toLowerCase().includes(value.trim().toLowerCase().replace(/\s+/g, "_"))).slice(0, 5);
    throw bad(`must be an IANA time zone such as Europe/Madrid.${value.trim() && near.length ? ` Did you mean ${near.join(", ")}?` : ""}`);
  }
  if (field.type === "date" && !(/^\d{4}-\d\d-\d\d$/.test(value) && realDate(value))) throw bad("must be a real date, as YYYY-MM-DD.");
  if (field.type === "datetime-local" && !(/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value) && realDate(value))) throw bad("must be a real date and time, as YYYY-MM-DDTHH:MM, without Z or an offset.");
  return field.type === "textarea" && !field.exact ? value.replace(/\r\n?/g, "\n") : value;
}

// Turns what a client sends into the values that the tool gets on the page.
export function values(id, given) {
  const list = inputs(id), unknown = Object.keys(given).filter((name) => !list.some((i) => i.name === name));
  try {
    if (unknown.length) throw new Error(`There is no input called ${unknown.slice(0, 5).map((name) => JSON.stringify(name.slice(0, 50))).join(", ")}.`);
    const missing = list.filter((i) => i.required && given[i.name] === undefined);
    if (missing.length) throw new Error(`Missing: ${missing.map((i) => i.name).join(", ")}.`);
    return Object.fromEntries(list.map((input) => [input.name, given[input.name] === undefined ? input.value : read(input, given[input.name])]));
  } catch (error) { throw new Error(`${error.message}\n\n${describe(id)}`); }
}

const COMMON = new Set("a an and any are as at be by can do does for from get how i if in into is it its me my of on or that the then this to use what when where which why will with you your al como con cual cuando de del desde donde el en es esta este la las lo los mi para por que se si sin su un una y".split(" "));

// The search of the page wants every word. A client writes a sentence, so here each word votes, and rare ones count more.
export function find(need, limit) {
  const total = Object.keys(tools).length, votes = {};
  for (const word of new Set(need.match(/[\p{L}\p{N}][\p{L}\p{N}.+-]*/gu)?.map((w) => w.replace(/[.+-]+$/, "").toLowerCase()))) {
    if (COMMON.has(word)) continue;
    let found = [];
    // "hashes" also finds "hash".
    for (let cut = 0; cut < 3 && !found.length && (!cut || word.length - cut > 3); cut++) found = search(tools, word.slice(0, word.length - cut), "en");
    found.forEach((id, i) => { votes[id] = (votes[id] || 0) + Math.log(total / found.length) * (1 + 1 / (i + 1)); });
  }
  return Object.entries(votes).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}
