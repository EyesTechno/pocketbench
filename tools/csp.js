import { fail } from "./fail.js";

const DIRECTIVES = {
  "default-src": ["Anything without its own rule", "Todo lo que no tiene su propia regla"],
  "script-src": ["JavaScript", "JavaScript"], "script-src-elem": ["<script> elements", "Elementos <script>"], "script-src-attr": ["Inline handlers such as onclick", "Manejadores en línea como onclick"],
  "style-src": ["Styles", "Estilos"], "style-src-elem": ["<style> and stylesheets", "<style> y hojas de estilo"], "style-src-attr": ["style attributes", "Atributos style"],
  "img-src": ["Images", "Imágenes"], "font-src": ["Fonts", "Fuentes"], "media-src": ["Audio and video", "Audio y vídeo"], "connect-src": ["Connections from scripts: fetch, WebSocket...", "Conexiones desde scripts: fetch, WebSocket..."],
  "frame-src": ["Pages inside an <iframe>", "Páginas dentro de un <iframe>"], "child-src": ["Frames and workers", "Marcos y workers"], "worker-src": ["Workers", "Workers"], "object-src": ["Plugins: <object> and <embed>", "Plugins: <object> y <embed>"], "manifest-src": ["The app manifest", "El manifiesto de la aplicación"], "fenced-frame-src": ["Pages inside a <fencedframe>", "Páginas dentro de un <fencedframe>"], "prefetch-src": ["Prefetching (obsolete)", "Precarga (obsoleta)"],
  "base-uri": ["Addresses allowed in <base>", "Direcciones admitidas en <base>"], "form-action": ["Where forms can be sent", "A dónde se pueden enviar formularios"], "frame-ancestors": ["Sites that can embed this page", "Sitios que pueden incluir esta página"],
};
const OTHERS = {
  sandbox: ["Restricts the page as if it were in a sandboxed <iframe>, except for", "Limita la página como si estuviera en un <iframe> con sandbox, salvo"],
  "report-uri": ["Sends reports of what it blocks to", "Envía avisos de lo que bloquea a"], "report-to": ["Sends reports to the group", "Envía avisos al grupo"],
  "upgrade-insecure-requests": ["Turns http:// addresses into https://", "Convierte las direcciones http:// en https://"], "block-all-mixed-content": ["Obsolete: browsers already do this", "Obsoleta: los navegadores ya lo hacen"],
  "require-trusted-types-for": ["Requires Trusted Types in risky functions such as innerHTML", "Exige Trusted Types en funciones de riesgo como innerHTML"], "trusted-types": ["Allowed Trusted Types policies", "Políticas de Trusted Types admitidas"],
  "plugin-types": ["Obsolete: browsers ignore it", "Obsoleta: los navegadores la ignoran"], "referrer": ["Obsolete: use the Referrer-Policy header", "Obsoleta: usa la cabecera Referrer-Policy"], "reflected-xss": ["Obsolete: browsers ignore it", "Obsoleta: los navegadores la ignoran"], "require-sri-for": ["Obsolete: browsers ignore it", "Obsoleta: los navegadores la ignoran"],
};
const SOURCES = {
  "'none'": ["nothing", "nada"], "'self'": ["this site", "este sitio"], "'unsafe-inline'": ["code written in the page itself", "código escrito en la propia página"], "'unsafe-eval'": ["eval and similar", "eval y similares"], "'wasm-unsafe-eval'": ["WebAssembly", "WebAssembly"],
  "'strict-dynamic'": ["scripts loaded by an allowed script", "scripts que cargue un script permitido"], "'unsafe-hashes'": ["handlers and styles that match a hash", "manejadores y estilos que coincidan con un hash"], "'report-sample'": ["(adds a sample to reports)", "(añade una muestra a los avisos)"], "'inline-speculation-rules'": ["speculation rules written in the page", "reglas de especulación escritas en la página"],
  "*": ["any site", "cualquier sitio"], "data:": ["data: addresses", "direcciones data:"], "blob:": ["blob: addresses", "direcciones blob:"], "https:": ["any HTTPS site", "cualquier sitio HTTPS"], "http:": ["any site, even without encryption", "cualquier sitio, incluso sin cifrar"],
};
const HASH = /^'sha(256|384|512)-[\w+/-]+={0,2}'$/i, NONCE = /^'nonce-[\w+/-]+={0,2}'$/i;
const TEXT = {
  en: {
    nonce: "code with this nonce", hash: "code with this hash", empty: "nothing", all: "everything",
    unknown: (n) => `${n}: browsers do not know this directive.`, repeated: (n) => `${n} is repeated: only the first one counts.`, quotes: (s) => `${s} needs single quotes: '${s}'.`, badSource: (s) => `${s} is not a valid source.`,
    noScript: "Scripts have no limit: add default-src or script-src.", inline: (n) => `${n} allows 'unsafe-inline': injected code would run. Use a nonce or hashes.`, eval: (n) => `${n} allows 'unsafe-eval': avoid it if you can.`, wide: (n, s) => `${n} allows ${s}: an attacker can load code from there.`,
    object: "Add object-src 'none' to block plugins.", base: "Add base-uri 'none' or 'self': it does not come from default-src.", ancestors: "Without frame-ancestors, any site can embed this page (unless X-Frame-Options forbids it).", form: "Without form-action, forms can be sent anywhere: it does not come from default-src.",
    none: (n) => `In ${n}, 'none' is ignored because there are other sources.`, dynamicAlone: (n) => `${n} has 'strict-dynamic' but no nonce or hash, so it blocks every script.`, example: "A nonce must be different in every response.", report: "Report-Only: browsers only send reports. This policy blocks nothing.", meta: "In a <meta> tag, browsers ignore frame-ancestors, sandbox and report-uri.", comma: (n) => `Policy ${n}`,
  },
  es: {
    nonce: "código con este nonce", hash: "código con este hash", empty: "nada", all: "todo",
    unknown: (n) => `${n}: los navegadores no conocen esta directiva.`, repeated: (n) => `${n} está repetida: solo cuenta la primera.`, quotes: (s) => `${s} necesita comillas simples: '${s}'.`, badSource: (s) => `${s} no es un origen válido.`,
    noScript: "Los scripts no tienen límite: añade default-src o script-src.", inline: (n) => `${n} permite 'unsafe-inline': el código inyectado se ejecutaría. Usa un nonce o hashes.`, eval: (n) => `${n} permite 'unsafe-eval': evítalo si puedes.`, wide: (n, s) => `${n} permite ${s}: un atacante puede cargar código desde ahí.`,
    object: "Añade object-src 'none' para bloquear los plugins.", base: "Añade base-uri 'none' o 'self': no se hereda de default-src.", ancestors: "Sin frame-ancestors, cualquier sitio puede incluir esta página (salvo que X-Frame-Options lo impida).", form: "Sin form-action, los formularios se pueden enviar a cualquier sitio: no se hereda de default-src.",
    none: (n) => `En ${n}, 'none' se ignora porque hay otros orígenes.`, dynamicAlone: (n) => `${n} tiene 'strict-dynamic' pero ningún nonce ni hash, así que bloquea todos los scripts.`, example: "El nonce debe ser distinto en cada respuesta.", report: "Report-Only: los navegadores solo envían avisos. Esta política no bloquea nada.", meta: "En una etiqueta <meta>, los navegadores ignoran frame-ancestors, sandbox y report-uri.", comma: (n) => `Política ${n}`,
  },
};

function explain(policy, t, at) {
  const found = {}, meaning = [], warnings = [];
  for (const part of policy.split(";")) {
    const [raw, ...values] = part.trim().split(/\s+/), name = raw.toLowerCase();
    if (!name) continue;
    if (name in found) { warnings.push(t.repeated(name)); continue; }
    if (Object.hasOwn(OTHERS, name)) { found[name] = values; meaning.push(`${name}: ${OTHERS[name][at]}${values.length ? ` ${values.join(" ")}` : ""}`); continue; }
    if (!Object.hasOwn(DIRECTIVES, name)) { meaning.push(t.unknown(raw)); continue; }
    const sources = values.map((v) => (/^'(?!nonce-|sha)/i.test(v) || /^[a-z]+:$/i.test(v) ? v.toLowerCase() : v));
    found[name] = sources;
    for (const s of sources) {
      if (Object.hasOwn(SOURCES, `'${s.toLowerCase()}'`) || /^(nonce|sha(256|384|512))-/i.test(s)) warnings.push(t.quotes(s));
      else if (s.startsWith("'") && !Object.hasOwn(SOURCES, s) && !HASH.test(s) && !NONCE.test(s)) warnings.push(t.badSource(s));
    }
    if (sources.length > 1 && sources.includes("'none'")) warnings.push(t.none(name));
    const words = sources.map((s) => (Object.hasOwn(SOURCES, s) ? SOURCES[s][at] : NONCE.test(s) ? t.nonce : HASH.test(s) ? t.hash : s));
    meaning.push(`${name}: ${DIRECTIVES[name][at]}\n  ${words.length ? [...new Set(words)].join(", ") : t.empty}`);
  }
  const from = ["script-src", "default-src"].find((n) => n in found), scripts = found[from];
  if (!scripts) warnings.push(t.noScript);
  else {
    const trusted = scripts.some((s) => HASH.test(s) || NONCE.test(s)), dynamic = scripts.includes("'strict-dynamic'");
    // A nonce, a hash or 'strict-dynamic' makes browsers ignore 'unsafe-inline'; 'strict-dynamic' also ignores lists of sites.
    if (scripts.includes("'unsafe-inline'") && !trusted && !dynamic) warnings.push(t.inline(from));
    if (scripts.includes("'unsafe-eval'")) warnings.push(t.eval(from));
    if (!dynamic) for (const s of ["*", "https:", "http:", "data:", "blob:"]) if (scripts.includes(s)) warnings.push(t.wide(from, s));
    if (dynamic && !trusted) warnings.push(t.dynamicAlone(from));
    if (scripts.some((s) => NONCE.test(s))) warnings.push(t.example);
  }
  const objects = found["object-src"] || found["default-src"];
  if (!objects || (objects.length && !objects.includes("'none'") && !found["object-src"])) warnings.push(t.object);
  if (!found["base-uri"]) warnings.push(t.base);
  if (!found["form-action"]) warnings.push(t.form);
  if (!found["frame-ancestors"]) warnings.push(t.ancestors);
  return { meaning, warnings: [...new Set(warnings)] };
}

export default {
  name: { en: "Content Security Policy explained", es: "Entender una Content Security Policy" },
  about: { en: "What each part of a CSP allows, and its weak points", es: "Qué permite cada parte de una CSP y sus puntos débiles" },
  category: "security",
  fields: [{ id: "text", type: "textarea", label: { en: "Policy", es: "Política" }, example: "Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com; img-src * data:; frame-ancestors 'none'" }],
  run({ text }, lang) {
    const t = TEXT[lang], tag = text.match(/<meta\b[^>]*?\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const body = (tag ? (tag[1] ?? tag[2]).replace(/&#39;|&apos;/g, "'") : text).trim();
    // There can be several headers, and each can hold several policies separated by commas. All of them apply.
    const policies = body.split(/^\s*(?=content-security-policy(?:-report-only)?\s*:)/im).flatMap((header) => {
      const name = header.match(/^content-security-policy(-report-only)?\s*:/i);
      return header.slice(name?.[0].length).split(",").filter((policy) => /[^\s;]/.test(policy)).map((policy) => ({ policy, report: !!name?.[1] }));
    });
    if (!policies.length) throw fail("Type a policy such as default-src 'self'.", "Escribe una política como default-src 'self'.");
    if (policies.length > 20) throw fail("There are too many policies.", "Hay demasiadas políticas.");
    return policies.flatMap(({ policy, report }, i) => {
      const { meaning, warnings } = explain(policy, t, lang === "es" ? 1 : 0), prefix = (l) => (policies.length > 1 ? `${TEXT[l].comma(i + 1)}: ` : "");
      if (report) warnings.unshift(t.report);
      if (tag) warnings.push(t.meta);
      return [
        { label: { en: `${prefix("en")}What it allows`, es: `${prefix("es")}Qué permite` }, value: meaning.join("\n") || t.all },
        ...(warnings.length ? [{ label: { en: `${prefix("en")}To review`, es: `${prefix("es")}Para revisar` }, value: warnings.join("\n") }] : []),
      ];
    });
  },
};
