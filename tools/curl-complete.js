// Turns what curl was asked for into what fetch needs.
import { toBase64, utf8 } from "./bytes.js";
import { NOTES, refuseVariables } from "./curl-notes.js";
import { fail } from "./fail.js";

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

const hasHeader = ({ headers }, wanted) => headers.some(([name]) => name.toLowerCase() === wanted.toLowerCase());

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

// curl turns {a,b} and [1-3] into several addresses. An IPv6 address and [] stay as they are, and so does what follows
// a backslash.
const NOT_GLOB = /\\[{}[\]]|\[\]|(?<=^[^/]*\/\/(?:[^/?#]*@)?)\[[\da-f:.]+(?:%[^\]]*)?\]/gi;

function resolveGlobs(request) {
  const { url, variables, hasGlobs } = request;
  if (!hasGlobs) return;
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
  request.url = url.replace(/\\([{}[\]])/g, "$1");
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

// curl sends the bytes of UTF-8. fetch makes one byte of each letter, and refuses the ones that do not fit.
function writeHeadersInBytes(request) {
  if (!request.headers.some(([, value]) => /[^\0-\x7f]/.test(value))) return;
  request.headers = request.headers.map(([name, value]) => [name, String.fromCharCode(...utf8(value))]);
  request.notes.push(NOTES.bytesOfHeader);
}

export function completeRequest(request) {
  if (!request.url) throw fail("The address is missing.", "Falta la dirección.");
  if (request.body !== null && request.form.length) {
    throw fail("Use either data or a form, not both.", "Usa datos o un formulario, no los dos.");
  }
  completeAddress(request);
  resolveGlobs(request);
  takeLogin(request);
  addImpliedHeaders(request);
  addQuery(request);
  dropFormType(request);
  chooseType(request);
  chooseMethod(request);
  writeHeadersInBytes(request);
  if (request.headers.some(([name]) => isForbidden(name))) request.notes.push(NOTES.ignored);
}
