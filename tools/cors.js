import { fail } from "./fail.js";

const SIMPLE_TYPES = ["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];
// A header is simple only when its value is too (Fetch standard, "CORS-safelisted request-header").
const UNSAFE = /[\0-\x08\x0a-\x1f"():<>?@[\\\]{}\x7f]/;
const SIMPLE_HEADERS = {
  accept: (v) => !UNSAFE.test(v),
  "accept-language": (v) => /^[\w *,.;=-]*$/.test(v) && !v.includes("_"),
  "content-language": (v) => /^[\w *,.;=-]*$/.test(v) && !v.includes("_"),
  "content-type": (v) => !UNSAFE.test(v) && SIMPLE_TYPES.includes(v.split(";")[0].trim().toLowerCase()),
  range: (v) => /^bytes=\d+-\d*$/.test(v),
};
// Code cannot set these: browsers drop them without a word ("forbidden request-header" in the Fetch standard).
const FORBIDDEN = /^(?:accept-(?:charset|encoding)|access-control-request-(?:headers|method|private-network)|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|referer|set-cookie|te|trailer|transfer-encoding|upgrade|via|proxy-.*|sec-.*)$/i;
const TEXT = {
  en: {
    ok: "The browser lets the page read the answer.", preflight: "The browser first asks with OPTIONS (a preflight), and that answer is right: it will send the request.", blocked: "The browser blocks it.", some: "Some browsers may block it.",
    needs: "Yes, because of:", simple: "No: it is a simple request.", method: (m) => `the method ${m}`, header: (h) => `the header ${h}`, value: (h, v) => `${h}: ${v}`,
    noOrigin: "Access-Control-Allow-Origin is missing.", several: "Access-Control-Allow-Origin appears more than once or holds a list: only one value is allowed. Choose it from the Origin header and add Vary: Origin.",
    slash: "Access-Control-Allow-Origin must not end in a slash or have a path.", other: (v, o) => `Access-Control-Allow-Origin says ${v}, but the page is at ${o}.`, star: "With credentials, Access-Control-Allow-Origin cannot be *. Write the origin.",
    credentials: "With credentials, Access-Control-Allow-Credentials: true is needed, in lower case.", noMethod: (m) => `Add ${m} to Access-Control-Allow-Methods.`, caseMethod: (m) => `Access-Control-Allow-Methods must say ${m}, in capital letters.`, noHeader: (h) => `Add ${h} to Access-Control-Allow-Headers.`, authorization: "Add Authorization to Access-Control-Allow-Headers: by the standard, the * does not include it, though some browsers still accept it.", literal: (n) => `With credentials, the * in ${n} is not a wildcard.`,
    ignored: (name) => `The browser ignores ${name}: code cannot set it, so the server does not have to allow it.`,
    vary: "Add Vary: Origin if the allowed origin changes with each request, so that caches do not mix answers.", check: "The answer to OPTIONS must have a 2xx status, and the real answer needs Access-Control-Allow-Origin too.",
  },
  es: {
    ok: "El navegador deja que la página lea la respuesta.", preflight: "El navegador pregunta antes con OPTIONS (preflight), y esa respuesta es correcta: enviará la petición.", blocked: "El navegador la bloquea.", some: "Algunos navegadores pueden bloquearla.",
    needs: "Sí, por:", simple: "No: es una petición simple.", method: (m) => `el método ${m}`, header: (h) => `la cabecera ${h}`, value: (h, v) => `${h}: ${v}`,
    noOrigin: "Falta Access-Control-Allow-Origin.", several: "Access-Control-Allow-Origin aparece varias veces o lleva una lista: solo admite un valor. Elígelo según la cabecera Origin y añade Vary: Origin.",
    slash: "Access-Control-Allow-Origin no puede acabar en barra ni llevar ruta.", other: (v, o) => `Access-Control-Allow-Origin dice ${v}, pero la página está en ${o}.`, star: "Con credenciales, Access-Control-Allow-Origin no puede ser *. Escribe el origen.",
    credentials: "Con credenciales hace falta Access-Control-Allow-Credentials: true, en minúsculas.", noMethod: (m) => `Añade ${m} a Access-Control-Allow-Methods.`, caseMethod: (m) => `Access-Control-Allow-Methods debe decir ${m}, en mayúsculas.`, noHeader: (h) => `Añade ${h} a Access-Control-Allow-Headers.`, authorization: "Añade Authorization a Access-Control-Allow-Headers: según el estándar, el * no la incluye, aunque algunos navegadores todavía la aceptan.", literal: (n) => `Con credenciales, el * de ${n} no es un comodín.`,
    ignored: (name) => `El navegador ignora ${name}: el código no puede ponerla, así que el servidor no tiene que permitirla.`,
    vary: "Añade Vary: Origin si el origen permitido cambia en cada petición, para que las cachés no mezclen respuestas.", check: "La respuesta a OPTIONS debe tener un estado 2xx, y la respuesta real también necesita Access-Control-Allow-Origin.",
  },
};
const HEADER = /^([!#$%&'*+.^_`|~\w-]+)\s*:\s*(.*)$/;
const list = (values) => values.join(",").split(",").map((v) => v.trim()).filter(Boolean);

export default {
  name: { en: "CORS checker", es: "Comprobar CORS" },
  about: { en: "Find out why a browser blocks a request to another site, and what to fix", es: "Averigua por qué un navegador bloquea una petición a otro sitio y qué arreglar" },
  category: "web",
  fields: [
    { id: "origin", type: "text", label: { en: "Origin of the page", es: "Origen de la página" }, example: "https://app.example.com" },
    { id: "method", type: "select", label: { en: "Method", es: "Método" }, options: Object.fromEntries(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].map((m) => [m, { en: m, es: m }])) },
    { id: "request", type: "textarea", label: { en: "Headers your code adds", es: "Cabeceras que añade tu código" }, example: "Content-Type: application/json\nAuthorization: Bearer token" },
    { id: "credentials", type: "checkbox", label: { en: "With cookies (credentials: \"include\")", es: "Con cookies (credentials: \"include\")" } },
    { id: "response", type: "textarea", label: { en: "Headers the server answers", es: "Cabeceras que responde el servidor" }, example: "Access-Control-Allow-Origin: *\nAccess-Control-Allow-Headers: Content-Type" },
  ],
  run({ origin, method, request, credentials, response }, lang) {
    const t = TEXT[lang], problems = [], reasons = [], notes = [];
    let page;
    try { page = new URL(origin.trim()); } catch { /* explained below */ }
    if (!page || !/^https?:$/.test(page.protocol)) throw fail("Type the origin of the page, such as https://app.example.com.", "Escribe el origen de la página, como https://app.example.com.");
    page = page.origin;
    // Curl and developer tools also show the status line, which is not a header.
    const read = (text) => text.split("\n").map((line) => line.trim()).filter((line) => line && !/^HTTP\/[\d.]+ \d/i.test(line));
    const written = read(request).map((line) => {
      const match = line.match(HEADER) || line.match(/^([!#$%&'*+.^_`|~\w-]+)()$/);
      if (!match) throw fail(`“${line.slice(0, 50)}” is not a header.`, `«${line.slice(0, 50)}» no es una cabecera.`);
      return [match[1], match[2]];
    });
    const sent = written.filter(([name]) => !FORBIDDEN.test(name));
    for (const [name] of written) if (FORBIDDEN.test(name)) notes.push(t.ignored(name));
    const headers = {};
    for (const line of read(response)) {
      const match = line.match(HEADER);
      if (match) (headers[match[1].toLowerCase()] ??= []).push(match[2].trim());
    }

    if (!["GET", "HEAD", "POST"].includes(method)) reasons.push(t.method(method));
    const unsafe = sent.filter(([name, value]) => {
      const id = name.toLowerCase(), simple = Object.hasOwn(SIMPLE_HEADERS, id) && value.length <= 128 && SIMPLE_HEADERS[id](value);
      if (!simple) reasons.push(value && Object.hasOwn(SIMPLE_HEADERS, id) ? t.value(name, value) : t.header(name));
      return !simple;
    });

    const allowed = headers["access-control-allow-origin"] || [], value = allowed[0];
    if (!value) problems.push(t.noOrigin);
    else if (allowed.length > 1 || /[,\s]/.test(value)) problems.push(t.several);
    else if (value === "*") { if (credentials) problems.push(t.star); } else if (value !== page) problems.push(/^https?:\/\/[^/]+\/./i.test(value) || value === `${page}/` ? t.slash : t.other(value, page));
    else if (!list(headers.vary || []).some((v) => v === "*" || v.toLowerCase() === "origin")) notes.push(t.vary);
    if (credentials && (headers["access-control-allow-credentials"] || []).join() !== "true") problems.push(t.credentials);

    if (reasons.length) {
      const methods = list(headers["access-control-allow-methods"] || []), names = list(headers["access-control-allow-headers"] || []).map((n) => n.toLowerCase());
      // Simple methods never need permission, even in a preflight.
      if (!["GET", "HEAD", "POST"].includes(method) && !methods.includes(method) && (credentials || !methods.includes("*"))) {
        problems.push(methods.some((m) => m.toUpperCase() === method) ? t.caseMethod(method) : t.noMethod(method));
        if (methods.includes("*")) problems.push(t.literal("Access-Control-Allow-Methods"));
      }
      let literal = false;
      for (const [name] of unsafe) {
        const id = name.toLowerCase();
        if (names.includes(id) || (names.includes("*") && !credentials && id !== "authorization")) continue;
        problems.push(id === "authorization" && names.includes("*") && !credentials ? t.authorization : t.noHeader(name));
        literal ||= credentials && names.includes("*");
      }
      if (literal) problems.push(t.literal("Access-Control-Allow-Headers"));
      notes.push(t.check);
    }
    return [
      { label: { en: "Result", es: "Resultado" }, value: problems.length ? `${problems.every((p) => p === t.authorization) ? t.some : t.blocked}\n${problems.map((p) => `- ${p}`).join("\n")}` : reasons.length ? t.preflight : t.ok },
      { label: { en: "Does the browser ask first (preflight)?", es: "¿Pregunta antes el navegador (preflight)?" }, value: reasons.length ? `${t.needs}\n${reasons.map((r) => `- ${r}`).join("\n")}` : t.simple },
      ...(notes.length ? [{ label: { en: "Keep in mind", es: "Ten en cuenta" }, value: notes.join("\n") }] : []),
    ];
  },
};
