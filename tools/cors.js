import { fail } from "./fail.js";
import { same } from "./texts.js";

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
// What a page can always send, without asking first.
const SIMPLE_METHODS = ["GET", "HEAD", "POST"];
const SIMPLE_TYPES = ["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];
const LONGEST_SIMPLE = 128;

// A header is simple only when its value is too (Fetch standard, "CORS-safelisted request-header").
const UNSAFE = /[\0-\x08\x0a-\x1f"():<>?@[\\\]{}\x7f]/;
const isLanguage = (value) => /^[\w *,.;=-]*$/.test(value) && !value.includes("_");

// bytes=5- is simple, and bytes=9-3 is not a range.
function isRange(value) {
  const [match, start, end] = /^bytes=(\d+)-(\d*)$/.exec(value) ?? [];
  return match !== undefined && (end === "" || BigInt(start) <= BigInt(end));
}

const SIMPLE_HEADERS = {
  accept: (value) => !UNSAFE.test(value),
  "accept-language": isLanguage,
  "content-language": isLanguage,
  "content-type": (value) => !UNSAFE.test(value) && SIMPLE_TYPES.includes(value.split(";")[0].trim().toLowerCase()),
  range: isRange,
};

// Code cannot set these: browsers drop them without a word ("forbidden request-header" in the Fetch standard).
const FORBIDDEN = new Set([
  "accept-charset",
  "accept-encoding",
  "access-control-request-headers",
  "access-control-request-method",
  "access-control-request-private-network",
  "connection",
  "content-length",
  "cookie",
  "cookie2",
  "date",
  "dnt",
  "expect",
  "host",
  "keep-alive",
  "origin",
  "referer",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "via",
]);

const isForbidden = (name) => FORBIDDEN.has(name.toLowerCase()) || /^(?:proxy|sec)-/i.test(name);

const TEXT = {
  en: {
    ok: "The browser lets the page read the answer.",
    preflight: "The browser first asks with OPTIONS (a preflight), and that answer is right: it will send the request.",
    blocked: "The browser blocks it.",
    some: "Some browsers may block it.",
    needs: "Yes, because of:",
    simple: "No: it is a simple request.",
    method: (method) => `the method ${method}`,
    header: (name) => `the header ${name}`,
    value: (name, value) => `${name}: ${value}`,
    noOrigin: "Access-Control-Allow-Origin is missing.",
    several:
      "Access-Control-Allow-Origin appears more than once or holds a list: only one value is allowed. Choose " +
      "it from the Origin header and add Vary: Origin.",
    slash: "Access-Control-Allow-Origin must not end in a slash or have a path.",
    other: (value, page) => `Access-Control-Allow-Origin says ${value}, but the page is at ${page}.`,
    star: "With credentials, Access-Control-Allow-Origin cannot be *. Write the origin.",
    credentials: "With credentials, Access-Control-Allow-Credentials: true is needed, in lower case.",
    noMethod: (method) => `Add ${method} to Access-Control-Allow-Methods.`,
    caseMethod: (method) => `Access-Control-Allow-Methods must say ${method}, in capital letters.`,
    noHeader: (name) => `Add ${name} to Access-Control-Allow-Headers.`,
    authorization:
      "Add Authorization to Access-Control-Allow-Headers: by the standard, the * does not include it, though " +
      "some browsers still accept it.",
    literal: (name) => `With credentials, the * in ${name} is not a wildcard.`,
    list: (name) => `The values of ${name} need commas between them. With anything else, the browser rejects it all.`,
    ignored: (name) => `The browser ignores ${name}: code cannot set it, so the server does not have to allow it.`,
    vary: "Add Vary: Origin if the allowed origin changes with each request, so that caches do not mix answers.",
    check: "The answer to OPTIONS must have a 2xx status, and the real answer needs Access-Control-Allow-Origin too.",
  },
  es: {
    ok: "El navegador deja que la página lea la respuesta.",
    preflight: "El navegador pregunta antes con OPTIONS (preflight), y esa respuesta es correcta: enviará la petición.",
    blocked: "El navegador la bloquea.",
    some: "Algunos navegadores pueden bloquearla.",
    needs: "Sí, por:",
    simple: "No: es una petición simple.",
    method: (method) => `el método ${method}`,
    header: (name) => `la cabecera ${name}`,
    value: (name, value) => `${name}: ${value}`,
    noOrigin: "Falta Access-Control-Allow-Origin.",
    several:
      "Access-Control-Allow-Origin aparece varias veces o lleva una lista: solo admite un valor. Elígelo " +
      "según la cabecera Origin y añade Vary: Origin.",
    slash: "Access-Control-Allow-Origin no puede acabar en barra ni llevar ruta.",
    other: (value, page) => `Access-Control-Allow-Origin dice ${value}, pero la página está en ${page}.`,
    star: "Con credenciales, Access-Control-Allow-Origin no puede ser *. Escribe el origen.",
    credentials: "Con credenciales hace falta Access-Control-Allow-Credentials: true, en minúsculas.",
    noMethod: (method) => `Añade ${method} a Access-Control-Allow-Methods.`,
    caseMethod: (method) => `Access-Control-Allow-Methods debe decir ${method}, en mayúsculas.`,
    noHeader: (name) => `Añade ${name} a Access-Control-Allow-Headers.`,
    authorization:
      "Añade Authorization a Access-Control-Allow-Headers: según el estándar, el * no la incluye, aunque " +
      "algunos navegadores todavía la aceptan.",
    literal: (name) => `Con credenciales, el * de ${name} no es un comodín.`,
    list: (name) => `Los valores de ${name} van separados por comas. Con otra cosa, el navegador lo rechaza todo.`,
    ignored: (name) =>
      `El navegador ignora ${name}: el código no puede ponerla, así que el servidor no tiene que permitirla.`,
    vary:
      "Añade Vary: Origin si el origen permitido cambia en cada petición, para que las cachés no mezclen " +
      "respuestas.",
    check:
      "La respuesta a OPTIONS debe tener un estado 2xx, y la respuesta real también necesita " +
      "Access-Control-Allow-Origin.",
  },
};

const HEADER = /^([!#$%&'*+.^_`|~\w-]+)\s*:\s*(.*)$/;
const ONLY_NAME = /^([!#$%&'*+.^_`|~\w-]+)()$/;
const isToken = (text) => ONLY_NAME.test(text);

function readOrigin(text) {
  try {
    const { protocol, origin } = new URL(text.trim());
    if (/^https?:$/.test(protocol)) return origin;
  } catch {
    // Not an address.
  }
  throw fail(
    "Type the origin of the page, such as https://app.example.com.",
    "Escribe el origen de la página, como https://app.example.com.",
  );
}

// Curl and developer tools also show the status line, which is not a header.
function headerLines(text) {
  const lines = text.split("\n").map((line) => line.trim());
  return lines.filter((line) => line && !/^HTTP\/[\d.]+ \d/i.test(line));
}

// The headers that the code adds, as a list of [name, value].
function readRequest(text) {
  return headerLines(text).map((line) => {
    const match = line.match(HEADER) || line.match(ONLY_NAME);
    if (match) return match.slice(1);
    const shown = line.slice(0, 50);
    throw fail(`“${shown}” is not a header.`, `«${shown}» no es una cabecera.`);
  });
}

// Returns a function that gives the values of a header, which can appear several times.
function readResponse(text) {
  const headers = {};
  for (const line of headerLines(text)) {
    const [match, name, value] = line.match(HEADER) || [];
    if (!match) continue;
    const id = name.toLowerCase();
    headers[id] ??= [];
    headers[id].push(value.trim());
  }
  return (name) => headers[name] || [];
}

const splitList = (values) =>
  values
    .join(",")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

function isSimple([name, value]) {
  const id = name.toLowerCase();
  return Object.hasOwn(SIMPLE_HEADERS, id) && value.length <= LONGEST_SIMPLE && SIMPLE_HEADERS[id](value);
}

// The checks return the problems that they find.
function checkOrigin(answered, page, credentials, words) {
  const [value, ...others] = answered("access-control-allow-origin");
  if (!value) return [words.noOrigin];
  if (others.length || /[,\s]/.test(value)) return [words.several];
  if (value === "*") return credentials ? [words.star] : [];
  if (value === page) return [];
  const hasPath = /^https?:\/\/[^/]+\/./i.test(value) || value === `${page}/`;
  return [hasPath ? words.slash : words.other(value, page)];
}

function checkMethod(answered, method, credentials, words) {
  const allowed = splitList(answered("access-control-allow-methods"));
  if (!allowed.every(isToken)) return [words.list("Access-Control-Allow-Methods")];
  const hasStar = allowed.includes("*");
  // Simple methods never need permission, even in a preflight.
  if (SIMPLE_METHODS.includes(method) || allowed.includes(method) || (hasStar && !credentials)) return [];
  const hasOtherCase = allowed.some((other) => other.toUpperCase() === method);
  const problem = hasOtherCase ? words.caseMethod(method) : words.noMethod(method);
  return hasStar ? [problem, words.literal("Access-Control-Allow-Methods")] : [problem];
}

function checkHeaders(answered, names, credentials, words) {
  const allowed = splitList(answered("access-control-allow-headers")).map((name) => name.toLowerCase());
  if (!allowed.every(isToken)) return [words.list("Access-Control-Allow-Headers")];
  const hasStar = allowed.includes("*");
  const isWildcard = hasStar && !credentials;
  const isAllowed = (id) => allowed.includes(id) || (isWildcard && id !== "authorization");
  const missing = names.filter((name) => !isAllowed(name.toLowerCase()));
  // With a wildcard, only Authorization can be missing.
  const problems = missing.map((name) => (isWildcard ? words.authorization : words.noHeader(name)));
  if (missing.length && hasStar && credentials) problems.push(words.literal("Access-Control-Allow-Headers"));
  return problems;
}

function describeResult(problems, asksFirst, words) {
  if (!problems.length) return asksFirst ? words.preflight : words.ok;
  const isOnlyDoubtful = problems.every((problem) => problem === words.authorization);
  return [isOnlyDoubtful ? words.some : words.blocked, ...problems.map((problem) => `- ${problem}`)].join("\n");
}

export default {
  name: { en: "CORS checker", es: "Comprobar CORS" },
  about: {
    en: "Find out why a browser blocks a request to another site, and what to fix",
    es: "Averigua por qué un navegador bloquea una petición a otro sitio y qué arreglar",
  },
  category: "web",
  fields: [
    {
      id: "origin",
      type: "text",
      label: { en: "Origin of the page", es: "Origen de la página" },
      example: "https://app.example.com",
    },
    {
      id: "method",
      type: "select",
      label: { en: "Method", es: "Método" },
      options: Object.fromEntries(METHODS.map((method) => [method, same(method)])),
    },
    {
      id: "request",
      type: "textarea",
      label: { en: "Headers your code adds", es: "Cabeceras que añade tu código" },
      example: "Content-Type: application/json\nAuthorization: Bearer token",
    },
    {
      id: "credentials",
      type: "checkbox",
      label: {
        en: 'With cookies (credentials: "include")',
        es: 'Con cookies (credentials: "include")',
      },
    },
    {
      id: "response",
      type: "textarea",
      label: { en: "Headers the server answers", es: "Cabeceras que responde el servidor" },
      example: "Access-Control-Allow-Origin: *\nAccess-Control-Allow-Headers: Content-Type",
    },
  ],

  run({ origin, method, request, credentials, response }, lang) {
    const words = TEXT[lang];
    const page = readOrigin(origin);
    const written = readRequest(request);
    const answered = readResponse(response);
    const ignored = written.filter(([name]) => isForbidden(name));
    const unsafe = written.filter((header) => !isForbidden(header[0]) && !isSimple(header));

    // Why the browser asks before it sends the request.
    const reasons = unsafe.map(([name, value]) => {
      const isKnown = Object.hasOwn(SIMPLE_HEADERS, name.toLowerCase());
      return value && isKnown ? words.value(name, value) : words.header(name);
    });
    if (!SIMPLE_METHODS.includes(method)) reasons.unshift(words.method(method));

    const problems = checkOrigin(answered, page, credentials, words);
    if (credentials && answered("access-control-allow-credentials").join() !== "true") {
      problems.push(words.credentials);
    }
    if (reasons.length) {
      const names = unsafe.map(([name]) => name);
      problems.push(...checkMethod(answered, method, credentials, words));
      problems.push(...checkHeaders(answered, names, credentials, words));
    }

    const notes = ignored.map(([name]) => words.ignored(name));
    const [allowed, ...others] = answered("access-control-allow-origin");
    const varies = splitList(answered("vary")).some((name) => name === "*" || name.toLowerCase() === "origin");
    if (allowed === page && !others.length && !varies) notes.push(words.vary);
    if (reasons.length) notes.push(words.check);

    const parts = [
      { label: { en: "Result", es: "Resultado" }, value: describeResult(problems, reasons.length > 0, words) },
      {
        label: {
          en: "Does the browser ask first (preflight)?",
          es: "¿Pregunta antes el navegador (preflight)?",
        },
        value: reasons.length ? [words.needs, ...reasons.map((reason) => `- ${reason}`)].join("\n") : words.simple,
      },
    ];
    if (notes.length) parts.push({ label: { en: "Keep in mind", es: "Ten en cuenta" }, value: notes.join("\n") });
    return parts;
  },
};
