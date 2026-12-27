import { fail } from "./fail.js";

const DIRECTIVES = {
  "default-src": { en: "Anything without its own rule", es: "Todo lo que no tiene su propia regla" },
  "script-src": { en: "JavaScript", es: "JavaScript" },
  "script-src-elem": { en: "<script> elements", es: "Elementos <script>" },
  "script-src-attr": { en: "Inline handlers such as onclick", es: "Manejadores en línea como onclick" },
  "style-src": { en: "Styles", es: "Estilos" },
  "style-src-elem": { en: "<style> and stylesheets", es: "<style> y hojas de estilo" },
  "style-src-attr": { en: "style attributes", es: "Atributos style" },
  "img-src": { en: "Images", es: "Imágenes" },
  "font-src": { en: "Fonts", es: "Fuentes" },
  "media-src": { en: "Audio and video", es: "Audio y vídeo" },
  "connect-src": {
    en: "Connections from scripts: fetch, WebSocket...",
    es: "Conexiones desde scripts: fetch, WebSocket...",
  },
  "frame-src": { en: "Pages inside an <iframe>", es: "Páginas dentro de un <iframe>" },
  "child-src": { en: "Frames and workers", es: "Marcos y workers" },
  "worker-src": { en: "Workers", es: "Workers" },
  "object-src": { en: "Plugins: <object> and <embed>", es: "Plugins: <object> y <embed>" },
  "manifest-src": { en: "The app manifest", es: "El manifiesto de la aplicación" },
  "fenced-frame-src": { en: "Pages inside a <fencedframe>", es: "Páginas dentro de un <fencedframe>" },
  "prefetch-src": { en: "Prefetching (obsolete)", es: "Precarga (obsoleta)" },
  "base-uri": { en: "Addresses allowed in <base>", es: "Direcciones admitidas en <base>" },
  "form-action": { en: "Where forms can be sent", es: "A dónde se pueden enviar formularios" },
  "frame-ancestors": { en: "Sites that can embed this page", es: "Sitios que pueden incluir esta página" },
};

const OTHERS = {
  sandbox: {
    en: "Restricts the page as if it were in a sandboxed <iframe>, except for",
    es: "Limita la página como si estuviera en un <iframe> con sandbox, salvo",
  },
  "report-uri": { en: "Sends reports of what it blocks to", es: "Envía avisos de lo que bloquea a" },
  "report-to": { en: "Sends reports to the group", es: "Envía avisos al grupo" },
  "upgrade-insecure-requests": {
    en: "Turns http:// addresses into https://",
    es: "Convierte las direcciones http:// en https://",
  },
  "block-all-mixed-content": { en: "Obsolete: browsers already do this", es: "Obsoleta: los navegadores ya lo hacen" },
  "require-trusted-types-for": {
    en: "Requires Trusted Types in risky functions such as innerHTML",
    es: "Exige Trusted Types en funciones de riesgo como innerHTML",
  },
  "trusted-types": { en: "Allowed Trusted Types policies", es: "Políticas de Trusted Types admitidas" },
  "plugin-types": { en: "Obsolete: browsers ignore it", es: "Obsoleta: los navegadores la ignoran" },
  referrer: { en: "Obsolete: use the Referrer-Policy header", es: "Obsoleta: usa la cabecera Referrer-Policy" },
  "reflected-xss": { en: "Obsolete: browsers ignore it", es: "Obsoleta: los navegadores la ignoran" },
  "require-sri-for": { en: "Obsolete: browsers ignore it", es: "Obsoleta: los navegadores la ignoran" },
};

const SOURCES = {
  "'none'": { en: "nothing", es: "nada" },
  "'self'": { en: "this site", es: "este sitio" },
  "'unsafe-inline'": { en: "code written in the page itself", es: "código escrito en la propia página" },
  "'unsafe-eval'": { en: "eval and similar", es: "eval y similares" },
  "'wasm-unsafe-eval'": { en: "WebAssembly", es: "WebAssembly" },
  "'strict-dynamic'": { en: "scripts loaded by an allowed script", es: "scripts que cargue un script permitido" },
  "'unsafe-hashes'": {
    en: "handlers and styles that match a hash",
    es: "manejadores y estilos que coincidan con un hash",
  },
  "'report-sample'": { en: "(adds a sample to reports)", es: "(añade una muestra a los avisos)" },
  "'inline-speculation-rules'": {
    en: "speculation rules written in the page",
    es: "reglas de especulación escritas en la página",
  },
  "*": { en: "any site", es: "cualquier sitio" },
  "data:": { en: "data: addresses", es: "direcciones data:" },
  "blob:": { en: "blob: addresses", es: "direcciones blob:" },
  "https:": { en: "any HTTPS site", es: "cualquier sitio HTTPS" },
  "http:": { en: "any site, even without encryption", es: "cualquier sitio, incluso sin cifrar" },
};

const HASH = /^'sha(256|384|512)-[\w+/-]+={0,2}'$/i;
const NONCE = /^'nonce-[\w+/-]+={0,2}'$/i;

const TEXT = {
  en: {
    nonce: "code with this nonce",
    hash: "code with this hash",
    empty: "nothing",
    ignored: "Browsers ignore",
    all: "everything",
    unknown: (name) => `${name}: browsers do not know this directive.`,
    repeated: (name) => `${name} is repeated: only the first one counts.`,
    quotes: (source) => `${source} needs single quotes: '${source}'.`,
    badSource: (source) => `${source} is not a valid source.`,
    noScript: "Scripts have no limit: add default-src or script-src.",
    inline: (name) => `${name} allows 'unsafe-inline': injected code would run. Use a nonce or hashes.`,
    eval: (name) => `${name} allows 'unsafe-eval': avoid it if you can.`,
    wide: (name, source) => `${name} allows ${source}: an attacker can load code from there.`,
    object: "Add object-src 'none' to block plugins.",
    base: "Add base-uri 'none' or 'self': it does not come from default-src.",
    ancestors: "Without frame-ancestors, any site can embed this page (unless X-Frame-Options forbids it).",
    form: "Without form-action, forms can be sent anywhere: it does not come from default-src.",
    none: (name) => `In ${name}, 'none' is ignored because there are other sources.`,
    dynamicAlone: (name) => `${name} has 'strict-dynamic' but no nonce or hash, so it blocks every script.`,
    example: "A nonce must be different in every response.",
    report: "Report-Only: browsers only send reports. This policy blocks nothing.",
    meta: "In a <meta> tag, browsers ignore frame-ancestors, sandbox and report-uri.",
    comma: (number) => `Policy ${number}`,
  },
  es: {
    nonce: "código con este nonce",
    hash: "código con este hash",
    empty: "nada",
    ignored: "Los navegadores ignoran",
    all: "todo",
    unknown: (name) => `${name}: los navegadores no conocen esta directiva.`,
    repeated: (name) => `${name} está repetida: solo cuenta la primera.`,
    quotes: (source) => `${source} necesita comillas simples: '${source}'.`,
    badSource: (source) => `${source} no es un origen válido.`,
    noScript: "Los scripts no tienen límite: añade default-src o script-src.",
    inline: (name) => `${name} permite 'unsafe-inline': el código inyectado se ejecutaría. Usa un nonce o hashes.`,
    eval: (name) => `${name} permite 'unsafe-eval': evítalo si puedes.`,
    wide: (name, source) => `${name} permite ${source}: un atacante puede cargar código desde ahí.`,
    object: "Añade object-src 'none' para bloquear los plugins.",
    base: "Añade base-uri 'none' o 'self': no se hereda de default-src.",
    ancestors: "Sin frame-ancestors, cualquier sitio puede incluir esta página (salvo que X-Frame-Options lo impida).",
    form: "Sin form-action, los formularios se pueden enviar a cualquier sitio: no se hereda de default-src.",
    none: (name) => `En ${name}, 'none' se ignora porque hay otros orígenes.`,
    dynamicAlone: (name) =>
      `${name} tiene 'strict-dynamic' pero ningún nonce ni hash, así que bloquea todos los scripts.`,
    example: "El nonce debe ser distinto en cada respuesta.",
    report: "Report-Only: los navegadores solo envían avisos. Esta política no bloquea nada.",
    meta: "En una etiqueta <meta>, los navegadores ignoran frame-ancestors, sandbox y report-uri.",
    comma: (number) => `Política ${number}`,
  },
};

// Sources that let anyone put code in the page.
const WIDE = ["*", "https:", "http:", "data:", "blob:"];
const MOST = 20;

const isKeyword = (source) => Object.hasOwn(SOURCES, source);
const isHash = (source) => HASH.test(source);
const isNonce = (source) => NONCE.test(source);

// Capital letters do not matter in keywords and schemes, but they do in the rest.
function normalize(source) {
  const isPlain = /^'(?!nonce-|sha)/i.test(source) || /^[a-z]+:$/i.test(source);
  return isPlain ? source.toLowerCase() : source;
}

function describeSource(source, lang) {
  if (isKeyword(source)) return SOURCES[source][lang];
  if (isNonce(source)) return TEXT[lang].nonce;
  return isHash(source) ? TEXT[lang].hash : source;
}

// Whether another source of the same directive makes browsers ignore this one. Sites add these for old browsers.
function isIgnored(source, name, sources) {
  const isDynamic = name.startsWith("script-src") && sources.includes("'strict-dynamic'");
  if (source === "'unsafe-inline'") {
    const isAboutCode = /^(?:default|script|style)-src/.test(name);
    return isAboutCode && (isDynamic || sources.some((other) => isHash(other) || isNonce(other)));
  }
  return isDynamic && (source === "'self'" || !source.startsWith("'"));
}

function describeSources(name, sources, lang) {
  const words = TEXT[lang];
  const ignored = sources.filter((source) => isIgnored(source, name, sources));
  const applied = sources.filter((source) => !ignored.includes(source));
  const allowed = new Set(applied.map((source) => describeSource(source, lang)));
  const lines = [[...allowed].join(", ") || words.empty];
  if (ignored.length) lines.push(`${words.ignored}: ${ignored.join(", ")}`);
  return lines.map((line) => `\n  ${line}`).join("");
}

function checkSources(name, sources, words) {
  const warnings = [];
  for (const source of sources) {
    const lacksQuotes = isKeyword(`'${source.toLowerCase()}'`) || /^(nonce|sha(256|384|512))-/i.test(source);
    const isKnown = isKeyword(source) || isHash(source) || isNonce(source);
    if (lacksQuotes) warnings.push(words.quotes(source));
    else if (source.startsWith("'") && !isKnown) warnings.push(words.badSource(source));
  }
  if (sources.length > 1 && sources.includes("'none'")) warnings.push(words.none(name));
  return warnings;
}

// Reads a policy. `found` has the values of each directive, and `meaning` a text for each one.
function readPolicy(policy, lang) {
  const words = TEXT[lang];
  const found = {};
  const meaning = [];
  const warnings = [];
  for (const part of policy.split(";")) {
    const [written, ...values] = part.trim().split(/\s+/);
    const name = written.toLowerCase();
    if (!name) continue;
    if (name in found) {
      warnings.push(words.repeated(name));
    } else if (Object.hasOwn(OTHERS, name)) {
      found[name] = values;
      meaning.push(`${name}: ${[OTHERS[name][lang], ...values].join(" ")}`);
    } else if (Object.hasOwn(DIRECTIVES, name)) {
      const sources = values.map(normalize);
      found[name] = sources;
      warnings.push(...checkSources(name, sources, words));
      meaning.push(`${name}: ${DIRECTIVES[name][lang]}${describeSources(name, sources, lang)}`);
    } else {
      meaning.push(words.unknown(written));
    }
  }
  return { found, meaning, warnings };
}

// The weak points of what decides which scripts run.
function checkScripts(found, words) {
  const name = ["script-src", "default-src"].find((directive) => directive in found);
  if (!name) return [words.noScript];
  const sources = found[name];
  const warnings = [];
  const isTrusted = sources.some((source) => isHash(source) || isNonce(source));
  const isDynamic = sources.includes("'strict-dynamic'");
  // A nonce, a hash or 'strict-dynamic' makes browsers ignore 'unsafe-inline'; 'strict-dynamic' also ignores lists of
  // sites.
  if (sources.includes("'unsafe-inline'") && !isTrusted && !isDynamic) warnings.push(words.inline(name));
  if (sources.includes("'unsafe-eval'")) warnings.push(words.eval(name));
  if (!isDynamic) {
    for (const source of WIDE) if (sources.includes(source)) warnings.push(words.wide(name, source));
  }
  if (isDynamic && !isTrusted) warnings.push(words.dynamicAlone(name));
  if (sources.some(isNonce)) warnings.push(words.example);
  return warnings;
}

// Without its own rule, plugins follow default-src, which only stops them if it allows nothing.
function letsPluginsIn(found) {
  if (found["object-src"]) return false;
  const sources = found["default-src"];
  return !sources || (sources.length > 0 && !sources.includes("'none'"));
}

function explain(policy, lang) {
  const words = TEXT[lang];
  const { found, meaning, warnings } = readPolicy(policy, lang);
  warnings.push(...checkScripts(found, words));
  if (letsPluginsIn(found)) warnings.push(words.object);
  if (!found["base-uri"]) warnings.push(words.base);
  if (!found["form-action"]) warnings.push(words.form);
  if (!found["frame-ancestors"]) warnings.push(words.ancestors);
  return { meaning, warnings: [...new Set(warnings)] };
}

const HEADER = /^content-security-policy(-report-only)?\s*:/i;
const BEFORE_HEADER = /^\s*(?=content-security-policy(?:-report-only)?\s*:)/im;
const META = /<meta\b[^>]*?\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

// There can be several headers, and each can hold several policies separated by commas. All of them apply.
function splitPolicies(text) {
  return text.split(BEFORE_HEADER).flatMap((header) => {
    const [name = "", reportOnly] = header.match(HEADER) || [];
    const policies = header.slice(name.length).split(",");
    return policies.filter((policy) => /[^\s;]/.test(policy)).map((policy) => ({ policy, isReportOnly: !!reportOnly }));
  });
}

export default {
  name: {
    en: "Content Security Policy explained",
    es: "Entender una Content Security Policy",
  },
  about: {
    en: "What each part of a CSP allows, and its weak points",
    es: "Qué permite cada parte de una CSP y sus puntos débiles",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Policy", es: "Política" },
      example:
        "Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' " +
        "https://cdn.example.com; img-src * data:; frame-ancestors 'none'",
    },
  ],

  run({ text }, lang) {
    const [tag, ...contents] = text.match(META) || [];
    const content = contents.find((found) => found !== undefined)?.replace(/&#39;|&apos;/g, "'");
    const policies = splitPolicies((content ?? text).trim());
    if (!policies.length) {
      throw fail("Type a policy such as default-src 'self'.", "Escribe una política como default-src 'self'.");
    }
    if (policies.length > MOST) throw fail("There are too many policies.", "Hay demasiadas políticas.");

    const words = TEXT[lang];
    return policies.flatMap(({ policy, isReportOnly }, i) => {
      const { meaning, warnings } = explain(policy, lang);
      if (isReportOnly) warnings.unshift(words.report);
      if (tag) warnings.push(words.meta);
      const hasSeveral = policies.length > 1;
      const label = (en, es) => ({
        en: hasSeveral ? `${TEXT.en.comma(i + 1)}: ${en}` : en,
        es: hasSeveral ? `${TEXT.es.comma(i + 1)}: ${es}` : es,
      });
      const parts = [{ label: label("What it allows", "Qué permite"), value: meaning.join("\n") || words.all }];
      if (warnings.length) parts.push({ label: label("To review", "Para revisar"), value: warnings.join("\n") });
      return parts;
    });
  },
};
