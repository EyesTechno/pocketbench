import { utf8 } from "./bytes.js";
import { readCookieDate } from "./cookie-date.js";
import { fail } from "./fail.js";
import { duration } from "./time-words.js";

const NAMES = {
  expires: "Expires",
  "max-age": "Max-Age",
  domain: "Domain",
  path: "Path",
  secure: "Secure",
  httponly: "HttpOnly",
  samesite: "SameSite",
  partitioned: "Partitioned",
  priority: "Priority",
};

const MOST_SECONDS = 400 * 86400;
const MOST_BYTES = 4096;

const TEXT = {
  en: {
    empty: "(empty)",
    decoded: "Decoded",
    session: "Until the browser closes: it has no date.",
    removed: "It is deleted now.",
    until: "Until",
    capped: "Browsers keep it for 400 days at most.",
    host: "Sent only to the exact host that set it.",
    subdomains: (domain) => `Sent to ${domain} and its subdomains.`,
    path: (path) => `Sent for addresses under ${path}`,
    noPath: "Sent for addresses under the folder of the page that set it.",
    secure: "Sent only over HTTPS.",
    httponly: "JavaScript cannot read it.",
    partitioned: "Kept apart for each site that embeds yours.",
    strict: "Never sent when coming from another site.",
    lax: "Sent from other sites only when following a link.",
    none: "Sent from any site.",
    noSameSite: "No SameSite: most browsers treat it as Lax.",
    fine: "Nothing to improve.",
    warnings: {
      noneSecure: "SameSite=None needs Secure: browsers reject it.",
      secure: "Add Secure so that it never travels without encryption.",
      httponly: "Add HttpOnly if JavaScript does not need to read it.",
      prefixSecure: "Its name starts with __Secure-, so it needs Secure: browsers reject it.",
      prefixHost: "Its name starts with __Host-, so it needs Secure, Path=/ and no Domain: browsers reject it.",
      partitioned: "Partitioned needs Secure: browsers reject it.",
      large: "It is larger than 4096 bytes: browsers reject it.",
      sameSite: "SameSite only accepts Strict, Lax or None.",
      date: "Browsers ignore this Expires. Write it as Wed, 21 Oct 2026 07:28:00 GMT.",
      maxAge: "Max-Age must be a whole number of seconds: it is ignored.",
      both: "Max-Age wins over Expires.",
      unknown: (name) => `“${name}” is not an attribute that browsers know.`,
      noName: "It has no name.",
    },
  },
  es: {
    empty: "(vacío)",
    decoded: "Descodificado",
    session: "Hasta cerrar el navegador: no tiene fecha.",
    removed: "Se borra ahora.",
    until: "Hasta",
    capped: "Los navegadores la guardan como mucho 400 días.",
    host: "Se envía solo al servidor exacto que la creó.",
    subdomains: (domain) => `Se envía a ${domain} y sus subdominios.`,
    path: (path) => `Se envía en las direcciones que cuelgan de ${path}`,
    noPath: "Se envía en las direcciones de la carpeta de la página que la creó.",
    secure: "Se envía solo por HTTPS.",
    httponly: "JavaScript no puede leerla.",
    partitioned: "Separada para cada sitio que incluye el tuyo.",
    strict: "Nunca se envía al venir de otro sitio.",
    lax: "Desde otros sitios solo se envía al seguir un enlace.",
    none: "Se envía desde cualquier sitio.",
    noSameSite: "Sin SameSite: la mayoría de navegadores la tratan como Lax.",
    fine: "Nada que mejorar.",
    warnings: {
      noneSecure: "SameSite=None necesita Secure: los navegadores la rechazan.",
      secure: "Añade Secure para que nunca viaje sin cifrar.",
      httponly: "Añade HttpOnly si JavaScript no necesita leerla.",
      prefixSecure: "Su nombre empieza por __Secure-, así que necesita Secure: los navegadores la rechazan.",
      prefixHost:
        "Su nombre empieza por __Host-, así que necesita Secure, Path=/ y no llevar Domain: los navegadores " +
        "la rechazan.",
      partitioned: "Partitioned necesita Secure: los navegadores la rechazan.",
      large: "Ocupa más de 4096 bytes: los navegadores la rechazan.",
      sameSite: "SameSite solo admite Strict, Lax o None.",
      date: "Los navegadores ignoran este Expires. Escríbelo como Wed, 21 Oct 2026 07:28:00 GMT.",
      maxAge: "Max-Age debe ser un número entero de segundos: se ignora.",
      both: "Max-Age tiene prioridad sobre Expires.",
      unknown: (name) => `«${name}» no es un atributo que conozcan los navegadores.`,
      noName: "No tiene nombre.",
    },
  },
};

// The name and the value of a pair. Without "=", everything is the value.
function split(pair) {
  const at = pair.indexOf("=");
  return at < 0 ? ["", pair.trim()] : [pair.slice(0, at).trim(), pair.slice(at + 1).trim()];
}

// The value without its % codes, or nothing if it has none.
function decode(value) {
  try {
    const text = decodeURIComponent(value);
    return text === value ? "" : text;
  } catch {
    return "";
  }
}

// Returns the attributes by their name in small letters, and the names that browsers do not know.
function readAttributes(parts) {
  const attributes = {};
  const unknown = [];
  for (const part of parts) {
    if (!part.trim()) continue;
    const at = part.indexOf("=");
    const name = (at < 0 ? part : part.slice(0, at)).trim();
    const id = name.toLowerCase();
    // The last one counts when an attribute is repeated.
    if (Object.hasOwn(NAMES, id)) attributes[id] = at < 0 ? "" : part.slice(at + 1).trim();
    else unknown.push(name);
  }
  return { attributes, unknown };
}

// Until when browsers keep it.
function describeEnd(attributes, words, lang) {
  const lines = [];
  const warnings = [];
  const hasAge = "max-age" in attributes;
  const hasDate = "expires" in attributes;
  const age = /^-?\d+$/.test(attributes["max-age"] ?? "") ? Number(attributes["max-age"]) : null;
  const date = hasDate ? readCookieDate(attributes.expires) : NaN;
  if (hasAge && age === null) warnings.push(words.warnings.maxAge);
  if (hasDate && Number.isNaN(date)) warnings.push(words.warnings.date);
  if (age !== null && hasDate) warnings.push(words.warnings.both);

  let seconds = 0;
  if (age !== null) {
    seconds = age;
    lines.push(`Max-Age: ${seconds > 0 ? duration(seconds, lang) : words.removed}`);
  } else if (Number.isNaN(date)) {
    lines.push(words.session);
  } else {
    seconds = (date - Date.now()) / 1000;
    lines.push(`Expires: ${seconds > 0 ? `${words.until} ${new Date(date).toISOString()}` : words.removed}`);
  }
  if (seconds > MOST_SECONDS) lines.push(words.capped);
  return { lines, warnings };
}

// Browsers reject a cookie without what its name or its attributes ask for. Returns the first problem, if any.
function checkSecure(name, attributes, domain) {
  const isSecure = "secure" in attributes;
  const start = name.toLowerCase();
  if (start.startsWith("__host-")) {
    const isRight = isSecure && attributes.path === "/" && !domain;
    if (!isRight) return "prefixHost";
  }
  if (isSecure) return null;
  if (start.startsWith("__secure-")) return "prefixSecure";
  if (attributes.samesite?.toLowerCase() === "none") return "noneSecure";
  return "partitioned" in attributes ? "partitioned" : "secure";
}

function describe(line, words, lang) {
  const [pair, ...rest] = line.split(";");
  const [name, value] = split(pair);
  const { attributes, unknown } = readAttributes(rest);
  const end = describeEnd(attributes, words, lang);
  const lines = [value || words.empty];
  const warnings = [...unknown.map(words.warnings.unknown), ...end.warnings];

  const decoded = decode(value);
  if (decoded) lines.push(`${words.decoded}: ${decoded}`);
  lines.push("", ...end.lines);

  const domain = (attributes.domain || "").replace(/^\./, "").toLowerCase();
  lines.push(domain ? `Domain: ${words.subdomains(domain)}` : words.host);
  lines.push(attributes.path?.startsWith("/") ? `Path: ${words.path(attributes.path)}` : words.noPath);
  for (const flag of ["secure", "httponly", "partitioned"]) {
    if (flag in attributes) lines.push(`${NAMES[flag]}: ${words[flag]}`);
  }
  const sameSite = (attributes.samesite || "").toLowerCase();
  if (["strict", "lax", "none"].includes(sameSite)) {
    lines.push(`SameSite=${attributes.samesite}: ${words[sameSite]}`);
  } else {
    lines.push(words.noSameSite);
    if ("samesite" in attributes) warnings.push(words.warnings.sameSite);
  }

  if (!name) warnings.push(words.warnings.noName);
  if (utf8(name + value).length > MOST_BYTES) warnings.push(words.warnings.large);
  const problem = checkSecure(name, attributes, domain);
  if (problem) warnings.push(words.warnings[problem]);
  if (!("httponly" in attributes)) warnings.push(words.warnings.httponly);
  return { name: name || words.empty, value: lines.join("\n"), advice: warnings.join("\n") || words.fine };
}

// Without the name of the header, the attributes tell the ones that a server sets.
function hasAttributes(cookie) {
  const [, ...parts] = cookie.split(";");
  return parts.some((part) => Object.hasOwn(NAMES, part.split("=")[0].trim().toLowerCase()));
}

function listSent(pairs, words) {
  const lines = pairs.map(([name, value]) => {
    const decoded = decode(value);
    const line = `${name || words.empty}: ${value || words.empty}`;
    return decoded ? `${line}\n  ${words.decoded}: ${decoded}` : line;
  });
  return {
    label: { en: `Cookies sent (${pairs.length})`, es: `Cookies enviadas (${pairs.length})` },
    value: lines.join("\n"),
  };
}

export default {
  name: { en: "Cookie reader", es: "Leer cookies" },
  about: {
    en: "Explain Set-Cookie headers and find mistakes, or list a Cookie header",
    es: "Explica cabeceras Set-Cookie y encuentra errores, o lista una cabecera Cookie",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: {
        en: "Set-Cookie or Cookie, one per line",
        es: "Set-Cookie o Cookie, una por línea",
      },
      example: "Set-Cookie: session=a%20b; Path=/; Max-Age=3600; SameSite=None",
    },
  ],

  run({ text }, lang) {
    const words = TEXT[lang];
    const lines = text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) {
      throw fail("Type a cookie such as id=1; Path=/; Secure.", "Escribe una cookie como id=1; Path=/; Secure.");
    }
    const results = [];
    const sent = [];
    for (const line of lines) {
      const [header = "", set] = line.match(/^(set-)?cookie:\s*/i) || [];
      const cookie = line.slice(header.length);
      if (header ? set : hasAttributes(cookie)) {
        const { name, value, advice } = describe(cookie, words, lang);
        results.push(
          { label: { en: `Cookie ${name}`, es: `Cookie ${name}` }, value },
          { label: { en: `Advice for ${name}`, es: `Consejos para ${name}` }, value: advice },
        );
      } else {
        const pairs = cookie.split(";").filter((pair) => pair.trim());
        sent.push(...pairs.map(split));
      }
    }
    if (sent.length) results.push(listSent(sent, words));
    if (!results.length) throw fail("There is no cookie here.", "Aquí no hay ninguna cookie.");
    return results;
  },
};
