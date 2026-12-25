import { duration } from "./time-words.js";
import { fail } from "./fail.js";

const NAMES = { expires: "Expires", "max-age": "Max-Age", domain: "Domain", path: "Path", secure: "Secure", httponly: "HttpOnly", samesite: "SameSite", partitioned: "Partitioned", priority: "Priority" };
const DAY = 86400;
const TEXT = {
  en: {
    empty: "(empty)", decoded: "Decoded", session: "Until the browser closes: it has no date.", removed: "It is deleted now.", until: "Until", capped: "Browsers keep it for 400 days at most.",
    host: "Sent only to the exact host that set it.", subdomains: (d) => `Sent to ${d} and its subdomains.`, path: (p) => `Sent for addresses under ${p}`, noPath: "Sent for addresses under the folder of the page that set it.",
    secure: "Sent only over HTTPS.", httponly: "JavaScript cannot read it.", partitioned: "Kept apart for each site that embeds yours.",
    strict: "Never sent when coming from another site.", lax: "Sent from other sites only when following a link.", none: "Sent from any site.", noSameSite: "No SameSite: most browsers treat it as Lax.",
    fine: "Nothing to improve.",
    w: { noneSecure: "SameSite=None needs Secure: browsers reject it.", secure: "Add Secure so that it never travels without encryption.", httponly: "Add HttpOnly if JavaScript does not need to read it.", prefixSecure: "Its name starts with __Secure-, so it needs Secure: browsers reject it.", prefixHost: "Its name starts with __Host-, so it needs Secure, Path=/ and no Domain: browsers reject it.", partitioned: "Partitioned needs Secure: browsers reject it.", large: "It is larger than 4096 bytes: browsers reject it.", sameSite: "SameSite only accepts Strict, Lax or None.", date: "The date in Expires is not valid and is ignored.", maxAge: "Max-Age must be a whole number of seconds: it is ignored.", both: "Max-Age wins over Expires.", unknown: (n) => `“${n}” is not an attribute that browsers know.`, noName: "It has no name." },
  },
  es: {
    empty: "(vacío)", decoded: "Descodificado", session: "Hasta cerrar el navegador: no tiene fecha.", removed: "Se borra ahora.", until: "Hasta", capped: "Los navegadores la guardan como mucho 400 días.",
    host: "Se envía solo al servidor exacto que la creó.", subdomains: (d) => `Se envía a ${d} y sus subdominios.`, path: (p) => `Se envía en las direcciones que cuelgan de ${p}`, noPath: "Se envía en las direcciones de la carpeta de la página que la creó.",
    secure: "Se envía solo por HTTPS.", httponly: "JavaScript no puede leerla.", partitioned: "Separada para cada sitio que incluye el tuyo.",
    strict: "Nunca se envía al venir de otro sitio.", lax: "Desde otros sitios solo se envía al seguir un enlace.", none: "Se envía desde cualquier sitio.", noSameSite: "Sin SameSite: la mayoría de navegadores la tratan como Lax.",
    fine: "Nada que mejorar.",
    w: { noneSecure: "SameSite=None necesita Secure: los navegadores la rechazan.", secure: "Añade Secure para que nunca viaje sin cifrar.", httponly: "Añade HttpOnly si JavaScript no necesita leerla.", prefixSecure: "Su nombre empieza por __Secure-, así que necesita Secure: los navegadores la rechazan.", prefixHost: "Su nombre empieza por __Host-, así que necesita Secure, Path=/ y no llevar Domain: los navegadores la rechazan.", partitioned: "Partitioned necesita Secure: los navegadores la rechazan.", large: "Ocupa más de 4096 bytes: los navegadores la rechazan.", sameSite: "SameSite solo admite Strict, Lax o None.", date: "La fecha de Expires no es válida y se ignora.", maxAge: "Max-Age debe ser un número entero de segundos: se ignora.", both: "Max-Age tiene prioridad sobre Expires.", unknown: (n) => `«${n}» no es un atributo que conozcan los navegadores.`, noName: "No tiene nombre." },
  },
};

const split = (pair) => { const at = pair.indexOf("="); return at < 0 ? ["", pair.trim()] : [pair.slice(0, at).trim(), pair.slice(at + 1).trim()]; };
function decoded(value) {
  try { const text = decodeURIComponent(value); return text === value ? null : text; } catch { return null; }
}
function describe(line, t, lang) {
  const [first, ...rest] = line.split(";"), [name, value] = split(first), attributes = {}, lines = [], warnings = [];
  for (const part of rest) {
    if (!part.trim()) continue;
    const at = part.indexOf("="), key = (at < 0 ? part : part.slice(0, at)).trim(), id = key.toLowerCase();
    // The last one counts when an attribute is repeated.
    if (Object.hasOwn(NAMES, id)) attributes[id] = at < 0 ? "" : part.slice(at + 1).trim(); else warnings.push(t.w.unknown(key));
  }
  const has = (id) => id in attributes;
  lines.push(value || t.empty);
  const readable = decoded(value);
  if (readable) lines.push(`${t.decoded}: ${readable}`);
  lines.push("");
  const maxAge = has("max-age") && /^-?\d+$/.test(attributes["max-age"]) ? Number(attributes["max-age"]) : null;
  if (has("max-age") && maxAge === null) warnings.push(t.w.maxAge);
  const date = has("expires") ? Date.parse(attributes.expires) : NaN;
  if (has("expires") && Number.isNaN(date)) warnings.push(t.w.date);
  if (maxAge !== null && has("expires")) warnings.push(t.w.both);
  let left = null;
  if (maxAge !== null) { left = maxAge; lines.push(`Max-Age: ${maxAge > 0 ? duration(maxAge, lang) : t.removed}`); }
  else if (!Number.isNaN(date)) { left = (date - Date.now()) / 1000; lines.push(`Expires: ${left > 0 ? `${t.until} ${new Date(date).toISOString()}` : t.removed}`); }
  else lines.push(t.session);
  if (left > 400 * DAY) lines.push(t.capped);
  const domain = (attributes.domain || "").replace(/^\./, "").toLowerCase();
  lines.push(domain ? `Domain: ${t.subdomains(domain)}` : t.host);
  lines.push(attributes.path?.startsWith("/") ? `Path: ${t.path(attributes.path)}` : t.noPath);
  for (const flag of ["secure", "httponly", "partitioned"]) if (has(flag)) lines.push(`${NAMES[flag]}: ${t[flag]}`);
  const sameSite = (attributes.samesite || "").toLowerCase(), known = ["strict", "lax", "none"].includes(sameSite);
  if (known) lines.push(`SameSite=${attributes.samesite}: ${t[sameSite]}`); else lines.push(t.noSameSite);
  if (has("samesite") && !known) warnings.push(t.w.sameSite);

  const prefix = name.toLowerCase();
  if (!name) warnings.push(t.w.noName);
  if (new TextEncoder().encode(name + value).length > 4096) warnings.push(t.w.large);
  if (prefix.startsWith("__host-") && (!has("secure") || attributes.path !== "/" || domain)) warnings.push(t.w.prefixHost);
  else if (prefix.startsWith("__secure-") && !has("secure")) warnings.push(t.w.prefixSecure);
  else if (sameSite === "none" && !has("secure")) warnings.push(t.w.noneSecure);
  else if (has("partitioned") && !has("secure")) warnings.push(t.w.partitioned);
  else if (!has("secure")) warnings.push(t.w.secure);
  if (!has("httponly")) warnings.push(t.w.httponly);
  return { name: name || t.empty, value: lines.join("\n"), warnings: warnings.join("\n") || t.fine };
}

export default {
  name: { en: "Cookie reader", es: "Leer cookies" },
  about: { en: "Explain Set-Cookie headers and find mistakes, or list a Cookie header", es: "Explica cabeceras Set-Cookie y encuentra errores, o lista una cabecera Cookie" },
  category: "web",
  fields: [{ id: "text", type: "textarea", label: { en: "Set-Cookie or Cookie, one per line", es: "Set-Cookie o Cookie, una por línea" }, example: "Set-Cookie: session=a%20b; Path=/; Max-Age=3600; SameSite=None" }],
  run({ text }, lang) {
    const t = TEXT[lang], lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!lines.length) throw fail("Type a cookie such as id=1; Path=/; Secure.", "Escribe una cookie como id=1; Path=/; Secure.");
    const results = [], sent = [];
    for (const line of lines) {
      const header = line.match(/^(set-)?cookie:\s*/i), body = header ? line.slice(header[0].length) : line;
      const looksSet = body.split(";").slice(1).some((part) => Object.hasOwn(NAMES, part.split("=")[0].trim().toLowerCase()));
      if (header ? header[1] : looksSet) {
        const { name, value, warnings } = describe(body, t, lang);
        results.push({ label: { en: `Cookie ${name}`, es: `Cookie ${name}` }, value }, { label: { en: `Advice for ${name}`, es: `Consejos para ${name}` }, value: warnings });
      } else sent.push(...body.split(";").filter((pair) => pair.trim()).map(split));
    }
    if (sent.length) results.push({ label: { en: `Cookies sent (${sent.length})`, es: `Cookies enviadas (${sent.length})` }, value: sent.map(([name, value]) => { const readable = decoded(value); return `${name || t.empty}: ${value || t.empty}${readable ? `\n  ${t.decoded}: ${readable}` : ""}`; }).join("\n") });
    if (!results.length) throw fail("There is no cookie here.", "Aquí no hay ninguna cookie.");
    return results;
  },
};
