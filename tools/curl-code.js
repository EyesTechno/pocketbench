// Writes a request as JavaScript code with fetch.
import { NOTES } from "./curl-notes.js";

const quote = (text) => JSON.stringify(text);

function writeHeaders(headers) {
  if (!headers.length) return [];
  const names = headers.map(([name]) => name.toLowerCase());
  // An array keeps headers that appear more than once.
  if (new Set(names).size < names.length) {
    return ["  headers: [", ...headers.map(([name, value]) => `    [${quote(name)}, ${quote(value)}],`), "  ],"];
  }
  return ["  headers: {", ...headers.map(([name, value]) => `    ${quote(name)}: ${quote(value)},`), "  },"];
}

// The body as an object of JavaScript. Only when nothing changes: big numbers, repeated keys and __proto__ would.
function writeJson(body) {
  try {
    const value = JSON.parse(body);
    const withoutSpaces = body.replace(/("(?:\\[^]|[^"\\])*")|\s+/g, "$1");
    if (typeof value !== "object" || JSON.stringify(value) !== withoutSpaces) return;
    if (withoutSpaces.includes('"__proto__":')) return;
    return JSON.stringify(value, null, 2).replace(/\n/g, "\n  ");
  } catch {
    // It is sent as text.
  }
}

// In application/x-ndjson and similar, each line is a JSON, and the last line break is needed.
const isJson = (type) => /json/i.test(type) && !/ndjson|json-?(?:l|seq)/i.test(type);

function writeBody({ headers, body, isUntyped }) {
  if (body === null) return [];
  if (isUntyped) return [`  body: new TextEncoder().encode(${quote(body)}),`];
  const [, type] = headers.find(([name]) => name.toLowerCase() === "content-type");
  const json = isJson(type) && writeJson(body);
  return [json ? `  body: JSON.stringify(${json}),` : `  body: ${quote(body)},`];
}

function writeField([name, { value, type, filename }]) {
  const isBlob = type || filename !== undefined;
  const options = type ? `, { type: ${quote(type)} }` : "";
  const content = isBlob ? `new Blob([${quote(value)}]${options})` : quote(value);
  const file = filename === undefined ? "" : `, ${quote(filename)}`;
  return `form.append(${quote(name)}, ${content}${file});`;
}

function writeOptions(request) {
  const { method, headers, form, seconds } = request;
  return [
    ...(method === "GET" ? [] : [`  method: ${quote(method)},`]),
    ...writeHeaders(headers),
    ...writeBody(request),
    ...(form.length ? ["  body: form,"] : []),
    ...(seconds ? [`  signal: AbortSignal.timeout(${Math.round(seconds * 1000)}),`] : []),
  ];
}

const withoutSlashes = (text) => text.replaceAll("\\", "");

function writeNotes({ notes, variables }, code, lang) {
  // The ones in -o and similar are not in the code. Inside a JSON, the others can have more or fewer backslashes.
  const plainCode = withoutSlashes(code);
  const written = variables.filter((variable) => plainCode.includes(withoutSlashes(quote(variable)).slice(1, -1)));
  const all = written.length ? [NOTES.variables(written.join(", ")), ...notes] : notes;
  // A line break would end the comment, and what follows would be code.
  return all.map((note) => `// ${note[lang].replace(/\s+/g, " ")}\n`).join("");
}

export function writeCode(request, lang) {
  const { url, method, form } = request;
  const options = writeOptions(request);
  const isHead = method.toUpperCase() === "HEAD";
  const code = [
    ...(form.length ? ["const form = new FormData();", ...form.map(writeField), ""] : []),
    options.length
      ? `const response = await fetch(${quote(url)}, {\n${options.join("\n")}\n});`
      : `const response = await fetch(${quote(url)});`,
    isHead
      ? "console.log(response.status, [...response.headers]);"
      : "console.log(response.status, await response.text());",
  ].join("\n");
  return writeNotes(request, code, lang) + code;
}
