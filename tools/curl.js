import { toBase64, utf8 } from "./bytes.js";
import { fail } from "./fail.js";
import { splitCommands } from "./shell-words.js";

// The short options and their long names.
const LETTERS = {
  X: "request",
  H: "header",
  d: "data",
  u: "user",
  b: "cookie",
  A: "user-agent",
  e: "referer",
  F: "form",
  I: "head",
  G: "get",
  L: "location",
  o: "output",
  m: "max-time",
  k: "insecure",
  x: "proxy",
  w: "write-out",
  s: "silent",
  S: "show-error",
  v: "verbose",
  i: "include",
  f: "fail",
  g: "globoff",
  N: "no-buffer",
  O: "remote-name",
  J: "remote-header-name",
  D: "dump-header",
  "#": "progress-bar",
  q: "disable",
  r: "range",
  T: "upload-file",
};

const WITH_VALUE = new Set([
  "request",
  "header",
  "data",
  "data-raw",
  "data-binary",
  "data-ascii",
  "data-urlencode",
  "json",
  "user",
  "cookie",
  "user-agent",
  "referer",
  "form",
  "form-string",
  "url",
  "output",
  "max-time",
  "connect-timeout",
  "proxy",
  "write-out",
  "upload-file",
  "retry",
  "oauth2-bearer",
  "dump-header",
  "range",
  "retry-delay",
  "retry-max-time",
  "trace",
  "trace-ascii",
  "url-query",
]);

const IGNORED = new Set([
  "location",
  "silent",
  "show-error",
  "verbose",
  "include",
  "fail",
  "globoff",
  "no-buffer",
  "remote-name",
  "remote-header-name",
  "dump-header",
  "disable",
  "compressed",
  "output",
  "write-out",
  "connect-timeout",
  "retry",
  "retry-delay",
  "retry-max-time",
  "retry-all-errors",
  "retry-connrefused",
  "trace",
  "trace-ascii",
  "trace-time",
  "http1.1",
  "http2",
  "no-progress-meter",
  "progress-bar",
  "fail-with-body",
]);

const WITHOUT_VALUE = new Set(["get", "head", "insecure"]);

// The words of the command, and what the shell would change in them, such as $TOKEN or $(date), which stays as it is.
function readWords(text) {
  const variables = new Set();
  const onVariable = (variable) => {
    variables.add(variable);
    return variable;
  };
  const [words = []] = splitCommands(text.trim().replace(/^\$\s+/, ""), { name: "curl", onVariable });
  return { words, variables: [...variables] };
}

// The options as a list of [name, value].
function readOptions(words) {
  const options = [];
  const rest = [...words];
  const valueOf = (shown) => {
    if (!rest.length) throw fail(`${shown} needs a value.`, `A ${shown} le falta un valor.`);
    return rest.shift();
  };
  const unknown = (shown) =>
    fail(`This tool does not know the option ${shown}.`, `Esta herramienta no conoce la opción ${shown}.`);
  // Several letters can go together, as in -sSL, and the last one can have its value next to it, as in -XPOST.
  const readLetters = (word) => {
    for (let i = 1; i < word.length; i++) {
      const name = LETTERS[word[i]];
      if (!name) throw unknown(`-${word[i]}`);
      if (WITH_VALUE.has(name)) {
        options.push([name, word.slice(i + 1) || valueOf(`-${word[i]}`)]);
        return;
      }
      options.push([name]);
    }
  };
  while (rest.length) {
    const word = rest.shift();
    if (word.startsWith("--")) {
      const name = word.slice(2);
      if (WITH_VALUE.has(name)) options.push([name, valueOf(word)]);
      else if (IGNORED.has(name) || WITHOUT_VALUE.has(name)) options.push([name]);
      else throw unknown(word);
    } else if (word.length > 1 && word[0] === "-") {
      readLetters(word);
    } else {
      options.push(["url", word]);
    }
  }
  return options;
}

// Reads value;type=...;filename=... from -F. Quotes keep a ; inside the value.
function readField(text) {
  let at = 0;
  const next = (keepsSpaces = false) => {
    const quoted = /\s*"((?:\\[^]|[^"\\])*)"[^;]*/y;
    quoted.lastIndex = at;
    const match = quoted.exec(text);
    const semicolon = text.indexOf(";", at);
    let end = semicolon < 0 ? text.length : semicolon;
    if (match) end = quoted.lastIndex;
    const raw = text.slice(at, end);
    at = end + 1;
    if (match) return match[1].replace(/\\(["\\])/g, "$1");
    // Outside quotes, curl leaves out the spaces around a value.
    return keepsSpaces ? raw : raw.trim();
  };
  const field = { value: next() };
  while (at < text.length) {
    const [start, name] = /^\s*(type|filename|headers|encoder)=/i.exec(text.slice(at)) || [];
    if (start) {
      at += start.length;
      field[name.toLowerCase()] = next();
    } else {
      // What follows a type, such as charset=utf-8, belongs to it. curl drops anything else.
      const more = next(true);
      if (field.type) field.type += `;${more}`;
    }
  }
  return field;
}

const NOTES = {
  blob: (field) => ({
    en: `fetch adds filename="blob" to the field ${field}: it is the only way to give it a type.`,
    es: `fetch añade filename="blob" al campo ${field}: solo así puede llevar un tipo.`,
  }),
  insecure: {
    en: "fetch always checks the certificate: there is no equivalent of --insecure.",
    es: "fetch siempre comprueba el certificado: no hay equivalente de --insecure.",
  },
  bytes: {
    en: "The body goes as bytes so that fetch does not add a Content-Type.",
    es: "El cuerpo va en bytes para que fetch no añada un Content-Type.",
  },
  lines: (field) => ({
    en: `fetch changes each line break of the field ${field} to \\r\\n, and curl does not.`,
    es: `fetch cambia cada salto de línea del campo ${field} por \\r\\n, y curl no.`,
  }),
  ignored: {
    en: "Browsers ignore some of these headers. They work in Node.js and similar.",
    es: "El navegador ignora algunas de estas cabeceras. Funcionan en Node.js y similares.",
  },
  bytesOfHeader: {
    en: "In a header, fetch takes one letter for each byte, so other letters look different here.",
    es: "En una cabecera, fetch usa una letra por byte, así que las demás letras se ven distintas aquí.",
  },
  variables: (names) => ({
    en: `The shell puts a value in place of ${names}. Here you have to write it.`,
    es: `La terminal pone un valor en lugar de ${names}. Aquí tienes que escribirlo.`,
  }),
};

const noFile = () =>
  fail(
    "fetch cannot read a file by its name. Put its contents in the command.",
    "fetch no puede leer un archivo por su nombre. Pon su contenido en la orden.",
  );

// What the command asks for. `implied` are the headers that come from other options, not from -H. `variables` are the
// texts that the shell would change, such as $TOKEN.
const newRequest = (variables) => ({
  variables,
  url: undefined,
  method: undefined,
  headers: [],
  implied: new Map(),
  removed: new Set(),
  cookies: [],
  body: null,
  form: [],
  notes: [],
  user: undefined,
  token: undefined,
  isGet: false,
  isHead: false,
  query: [],
  isUntyped: false,
  hasGlobs: true,
  seconds: 0,
});

// curl puts & between the pieces, except before those of --json.
function addData(request, piece, gap = "&") {
  request.body = request.body ? request.body + gap + piece : piece;
}

function addPlainData(request, value) {
  if (value.startsWith("@")) throw noFile();
  addData(request, value);
}

// Once encoded, nobody could find $NAME in the code to write its value.
function refuseVariables({ variables }, text) {
  const variable = variables.find((name) => text.includes(name));
  if (!variable) return;
  throw fail(
    `Write the value of ${variable} in the command: this part goes encoded.`,
    `Escribe el valor de ${variable} en la orden: esta parte va codificada.`,
  );
}

const percent = (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`;

// Text for --data-urlencode or --url-query. The first = separates the name, even after an @. Without any =, what follows
// an @ is a file.
function encodeData(request, value) {
  const [match, name, content = value] = /^([^=]*)=([^]*)$/.exec(value) || [];
  if (match === undefined && value.includes("@")) throw noFile();
  refuseVariables(request, content);
  const encoded = encodeURIComponent(content).replace(/[!'()*]/g, percent);
  return name ? `${name}=${encoded}` : encoded;
}

// The type that curl gives to a file from the end of its name. The others go as bytes.
const TYPES_OF_FILES = [
  [/\.gif$/i, "image/gif"],
  [/\.jpe?g$/i, "image/jpeg"],
  [/\.png$/i, "image/png"],
  [/\.svg$/i, "image/svg+xml"],
  [/\.txt$/i, "text/plain"],
  [/\.html?$/i, "text/html"],
  [/\.pdf$/i, "application/pdf"],
  [/\.xml$/i, "application/xml"],
];

const typeOfFile = (name = "") => TYPES_OF_FILES.find(([end]) => end.test(name))?.[1];

function addFormField(request, text, readParts) {
  const equals = text.indexOf("=");
  if (equals < 1) {
    throw fail(`"${text}" is not a form field such as name=value.`, `«${text}» no es un campo del tipo nombre=valor.`);
  }
  const name = text.slice(0, equals);
  const field = readParts(text.slice(equals + 1));
  if (field.headers !== undefined || field.encoder !== undefined) {
    throw fail(
      "fetch cannot add headers or an encoder to a form field.",
      "fetch no puede añadir cabeceras ni un codificador a un campo de formulario.",
    );
  }
  field.type ||= typeOfFile(field.filename);
  const isText = field.filename === undefined && !field.type;
  if (field.type && field.filename === undefined) request.notes.push(NOTES.blob(name));
  if (isText && /\n/.test(field.value.replaceAll("\r\n", ""))) request.notes.push(NOTES.lines(name));
  request.form.push([name, field]);
}

// What each option does. The ones that are not here nor in IGNORED have no equivalent.
const APPLY = {
  url(request, value) {
    // Browsers also copy it for the old console of Windows, which has ^ before each quote and each line break.
    if (value.startsWith("^")) {
      throw fail(
        'This is for the Windows cmd. In the browser, choose "Copy as cURL (bash)".',
        "Esto es para el cmd de Windows. En el navegador, elige «Copiar como cURL (bash)».",
      );
    }
    if (request.url) throw fail("There is more than one address.", "Hay más de una dirección.");
    request.url = value;
  },
  request(request, value) {
    request.method = value;
  },
  header(request, value) {
    const [match, name, content = ""] = /^([^:;]+)(?::\s*([^]*)|;)$/.exec(value) || [];
    if (!match) {
      throw fail(
        `"${value}" is not a header such as Name: value.`,
        `«${value}» no es una cabecera del tipo Nombre: valor.`,
      );
    }
    // "Name:" removes the header in curl; "Name;" sends it empty.
    if (!content && !match.endsWith(";")) request.removed.add(name.trim().toLowerCase());
    else request.headers.push([name.trim(), content.trim()]);
  },
  data: addPlainData,
  "data-binary": addPlainData,
  "data-ascii": addPlainData,
  "data-raw": (request, value) => addData(request, value),
  json(request, value) {
    if (value.startsWith("@")) throw noFile();
    addData(request, value, "");
    request.implied.set("Content-Type", "application/json").set("Accept", "application/json");
  },
  "data-urlencode": (request, value) => addData(request, encodeData(request, value)),
  "url-query"(request, value) {
    // After a + it is already encoded.
    request.query.push(value.startsWith("+") ? value.slice(1) : encodeData(request, value));
  },
  form: (request, text) =>
    addFormField(request, text, (value) => {
      if (/^[@<]/.test(value)) throw noFile();
      if (value.startsWith("(")) {
        throw fail(
          "In -F, a ( at the start opens a group of parts, and fetch has none. For a text, use --form-string.",
          "En -F, un ( al principio abre un grupo de partes, y fetch no tiene. Para un texto, usa --form-string.",
        );
      }
      return readField(value);
    }),
  "form-string": (request, text) => addFormField(request, text, (value) => ({ value })),
  user(request, value) {
    request.user = value;
  },
  "oauth2-bearer"(request, value) {
    request.token = value;
  },
  cookie(request, value) {
    if (!value.includes("=")) throw noFile();
    request.cookies.push(value);
  },
  "user-agent": (request, value) => request.implied.set("User-Agent", value),
  // ;auto is for the next addresses of a redirection, and it is not sent.
  referer: (request, value) => request.implied.set("Referer", value.replace(/;auto$/, "")),
  globoff(request) {
    request.hasGlobs = false;
  },
  get(request) {
    request.isGet = true;
  },
  head(request) {
    request.isHead = true;
  },
  "max-time"(request, value) {
    request.seconds = Number(value);
    if (!(request.seconds >= 0)) {
      throw fail("--max-time needs a number of seconds.", "--max-time necesita un número de segundos.");
    }
  },
  insecure: (request) => request.notes.push(NOTES.insecure),
  // A single number is where it starts.
  range: (request, value) => request.implied.set("Range", `bytes=${value}${value.includes("-") ? "" : "-"}`),
};

function readRequest(options, variables) {
  const request = newRequest(variables);
  for (const [name, value] of options) {
    if (Object.hasOwn(APPLY, name)) {
      APPLY[name](request, value);
    } else if (!IGNORED.has(name)) {
      throw fail(`fetch has no equivalent of --${name}.`, `fetch no tiene equivalente de --${name}.`);
    }
  }
  return request;
}

const hasHeader = ({ headers }, wanted) => headers.some(([name]) => name.toLowerCase() === wanted.toLowerCase());

// curl turns {a,b} and [1-3] into several addresses. An IPv6 address and [] stay as they are, and so does what follows
// a backslash.
const NOT_GLOB = /\\[{}[\]]|\[\]|(?<=^[^/]*\/\/(?:[^/?#]*@)?)\[[\da-f:.]+(?:%[^\]]*)?\]/gi;

function resolveGlobs({ url, variables }) {
  // The shell changes ${HOST} before curl sees it.
  const withoutVariables = variables.reduce((text, variable) => text.replaceAll(variable, ""), url);
  if (/[{}[\]]/.test(withoutVariables.replace(NOT_GLOB, ""))) {
    throw fail(
      "curl uses { } and [ ] in an address to make several. " +
        "Write a single address, or add -g if they are part of it.",
      "curl usa { } y [ ] en una dirección para crear varias. " +
        "Escribe una sola, o añade -g si forman parte de ella.",
    );
  }
  return url.replace(/\\([{}[\]])/g, "$1");
}

// fetch refuses an address with a password, so it goes in a header.
function takeLogin(request) {
  const [match, start, login] = /^([^/]*\/\/)([^/?#]*)@/.exec(request.url) || [];
  if (!match) return;
  request.url = start + request.url.slice(match.length);
  if (request.user !== undefined || !login) return;
  try {
    request.user = decodeURIComponent(login);
  } catch {
    request.user = login;
  }
}

// Values written by hand in -H win over the ones other options add.
function addImpliedHeaders(request) {
  const { implied, cookies, token, user } = request;
  // curl joins the cookies; of any other repeated option it keeps the last one. A token wins over a password.
  if (cookies.length) implied.set("Cookie", cookies.join(";"));
  if (token !== undefined) {
    implied.set("Authorization", `Bearer ${token}`);
  } else if (user !== undefined) {
    refuseVariables(request, user);
    const login = user.includes(":") ? user : `${user}:`;
    implied.set("Authorization", `Basic ${toBase64(utf8(login))}`);
  }
  for (const [name, value] of implied) {
    // An empty -A or -e sends no header.
    const isWanted = value && !request.removed.has(name.toLowerCase());
    if (isWanted && !hasHeader(request, name)) request.headers.push([name, value]);
  }
}

// Here go the pieces of --url-query and, with -G, the data.
function addQuery(request) {
  if (request.isGet && request.body !== null) {
    if (request.query.length) {
      throw fail("Use either -G or --url-query, not both.", "Usa -G o --url-query, no los dos.");
    }
    request.query.push(request.body);
    request.body = null;
  }
  if (!request.query.length) return;
  const [, base, hash] = /^([^#]*)([^]*)$/.exec(request.url);
  const gap = /[?&]$/.test(base) ? "" : "&";
  request.url = `${base}${base.includes("?") ? gap : "?"}${request.query.join("&")}${hash}`;
}

// Between the fields of a form goes a text that fetch chooses and adds to the type, so the one of -H would not have it.
function dropFormType(request) {
  if (!request.form.length) return;
  request.headers = request.headers.filter(([name, value]) => {
    if (name.toLowerCase() !== "content-type" || !/^multipart\//i.test(value)) return true;
    if (/^multipart\/form-data\b/i.test(value)) return false;
    throw fail(
      "fetch can only send a form as multipart/form-data.",
      "fetch solo puede enviar un formulario como multipart/form-data.",
    );
  });
}

// For a text, fetch adds a Content-Type of its own; for bytes, none.
function chooseType(request) {
  if (request.body === null || hasHeader(request, "Content-Type")) return;
  if (request.removed.has("content-type")) {
    request.isUntyped = true;
    request.notes.push(NOTES.bytes);
  } else {
    request.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
  }
}

function chooseMethod(request) {
  const hasData = request.body !== null || request.form.length > 0;
  let usual = hasData ? "POST" : "GET";
  if (request.isHead) usual = "HEAD";
  request.method ||= usual;
  if (hasData && /^(get|head)$/i.test(request.method)) {
    throw fail(`fetch cannot send data with ${request.method}.`, `fetch no puede enviar datos con ${request.method}.`);
  }
  if (hasData && request.implied.has("Range")) {
    throw fail("Use --range only without data.", "Usa --range solo sin datos.");
  }
}

// The headers that only the browser can write: https://fetch.spec.whatwg.org/#forbidden-request-header
const FORBIDDEN_NAMES = [
  "accept-charset",
  "accept-encoding",
  "access-control-request-headers",
  "access-control-request-method",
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
];
const isForbidden = (name) => FORBIDDEN_NAMES.includes(name.toLowerCase()) || /^(proxy|sec)-/i.test(name);

// What fetch reads. An address that starts with a variable can have its http:// there.
function completeAddress(request) {
  const { url, variables } = request;
  if (variables.some((variable) => url.startsWith(variable))) return;
  const [, scheme] = /^([a-z][a-z\d+.-]*):\/\//i.exec(url) ?? [];
  if (!scheme) {
    request.url = `http://${url}`;
  } else if (!/^https?$/i.test(scheme)) {
    throw fail(
      `fetch only reads addresses with http or https, not ${scheme}.`,
      `fetch solo lee direcciones con http o https, no ${scheme}.`,
    );
  }
}

// curl sends the bytes of UTF-8. fetch makes one byte of each letter, and refuses the ones that do not fit.
function writeHeadersInBytes(request) {
  if (!request.headers.some(([, value]) => /[^\0-\x7f]/.test(value))) return;
  request.headers = request.headers.map(([name, value]) => [name, String.fromCharCode(...utf8(value))]);
  request.notes.push(NOTES.bytesOfHeader);
}

// Turns what curl was asked for into what fetch needs.
function completeRequest(request) {
  if (!request.url) throw fail("The address is missing.", "Falta la dirección.");
  if (request.body !== null && request.form.length) {
    throw fail("Use either data or a form, not both.", "Usa datos o un formulario, no los dos.");
  }
  completeAddress(request);
  if (request.hasGlobs) request.url = resolveGlobs(request);
  takeLogin(request);
  addImpliedHeaders(request);
  addQuery(request);
  dropFormType(request);
  chooseType(request);
  chooseMethod(request);
  writeHeadersInBytes(request);
  if (request.headers.some(([name]) => isForbidden(name))) request.notes.push(NOTES.ignored);
}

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

function writeCode(request, lang) {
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

export default {
  name: { en: "curl to fetch", es: "curl a fetch" },
  about: {
    en: "Turn a curl command into JavaScript code with fetch",
    es: "Convierte una orden de curl en código JavaScript con fetch",
  },
  category: "web",
  file: "request.js",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "curl command", es: "Orden de curl" },
      example:
        "curl https://api.example.com/items \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\": \"Ada\"}'",
    },
  ],

  run({ text }, lang = "en") {
    const { words, variables } = readWords(text);
    if (words.shift() !== "curl") {
      throw fail("The command has to start with curl.", "La orden tiene que empezar por curl.");
    }
    const request = readRequest(readOptions(words), variables);
    completeRequest(request);
    return writeCode(request, lang);
  },
};
