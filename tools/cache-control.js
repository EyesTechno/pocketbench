import { duration } from "./time-words.js";
import { fail } from "./fail.js";

// Each text may hold {t}, the time given to the directive.
const DIRECTIVES = {
  "no-store": ["Nobody may keep a copy.", "Nadie puede guardar una copia."],
  "no-cache": ["A copy may be kept, but it must be checked with the server before every use.", "Se puede guardar una copia, pero hay que comprobarla con el servidor antes de cada uso."],
  private: ["Only the person's browser may keep it, not CDNs or proxies.", "Solo puede guardarla el navegador de cada persona, no las CDN ni los proxies."],
  public: ["CDNs and proxies may keep it too, even if the request was signed in.", "También pueden guardarla las CDN y los proxies, aunque la petición llevara credenciales."],
  "max-age": ["It is fresh for {t}.", "Es reciente durante {t}.", true],
  "s-maxage": ["CDNs and proxies treat it as fresh for {t}, whatever max-age says.", "Las CDN y los proxies la consideran reciente durante {t}, diga lo que diga max-age.", true],
  "must-revalidate": ["Once old, it must be checked with the server. It is never served old, even if the server is down.", "Cuando deja de ser reciente, hay que comprobarla con el servidor. Nunca se sirve antigua, ni con el servidor caído."],
  "proxy-revalidate": ["Like must-revalidate, but only for CDNs and proxies.", "Como must-revalidate, pero solo para CDN y proxies."],
  "must-understand": ["Keep it only if the cache knows the rules of its status code. Send no-store too, for older caches.", "Guárdala solo si la caché conoce las reglas de su código de estado. Envía también no-store, para cachés antiguas."],
  "no-transform": ["Proxies must not change it, for example by compressing images.", "Los proxies no pueden cambiarla, por ejemplo comprimiendo imágenes."],
  immutable: ["While fresh it never changes, so reloading the page does not check it again.", "Mientras es reciente no cambia, así que recargar la página no vuelve a comprobarla."],
  "stale-while-revalidate": ["For {t} more, the old copy is served while a new one is fetched.", "Durante {t} más, se sirve la copia antigua mientras se pide una nueva.", true],
  "stale-if-error": ["For {t} more, the old copy may be served if the server fails.", "Durante {t} más, se puede servir la copia antigua si el servidor falla.", true],
  "max-stale": ["In a request: a copy that is up to {t} old is fine.", "En una petición: vale una copia caducada hace como mucho {t}.", true, ["In a request: any old copy is fine.", "En una petición: vale cualquier copia caducada."]],
  "min-fresh": ["In a request: it must still be fresh for {t}.", "En una petición: debe seguir siendo reciente durante {t}.", true],
  "only-if-cached": ["In a request: answer only from the cache, or with a 504.", "En una petición: responde solo desde la caché, o con un 504."],
};
const TEXT = {
  en: {
    unknown: (n) => `${n}: not a known directive. Caches ignore it.`, number: (n) => `${n} needs a whole number of seconds, such as ${n}=3600.`, repeated: (n) => `${n} appears more than once.`, extra: (n) => `${n} does not take a value.`,
    fields: (n, v) => `${n}="${v}": applies only to these headers: ${v}.`, semicolon: "Separate directives with commas, not semicolons.",
    noStore: "no-store already forbids any copy, so the rest has no effect.", both: "public and private contradict each other.", shared: "s-maxage has no effect with private, because no CDN or proxy may keep it.", immutable: "immutable needs a max-age to have an effect.",
    missing: "There is no max-age: each cache may decide how long it lasts. Add one, or no-cache.",
    never: "Never kept.", always: "Kept, but checked every time.", fresh: (d) => `Used without asking for ${d}, then checked.`, zero: "Kept, but it is old at once, so it is checked.", unclear: "The cache decides, unless there is an Expires header.", not: "Not kept.",
    browser: "Browser", cdn: "CDNs and proxies",
  },
  es: {
    unknown: (n) => `${n}: no es una directiva conocida. Las cachés la ignoran.`, number: (n) => `${n} necesita un número entero de segundos, como ${n}=3600.`, repeated: (n) => `${n} aparece más de una vez.`, extra: (n) => `${n} no lleva valor.`,
    fields: (n, v) => `${n}="${v}": se aplica solo a estas cabeceras: ${v}.`, semicolon: "Separa las directivas con comas, no con punto y coma.",
    noStore: "no-store ya prohíbe cualquier copia, así que el resto no tiene efecto.", both: "public y private se contradicen.", shared: "s-maxage no tiene efecto con private, porque ninguna CDN ni proxy puede guardarla.", immutable: "immutable necesita un max-age para tener efecto.",
    missing: "No hay max-age: cada caché puede decidir cuánto dura. Añade uno, o no-cache.",
    never: "Nunca se guarda.", always: "Se guarda, pero se comprueba siempre.", fresh: (d) => `Se usa sin preguntar durante ${d}; después se comprueba.`, zero: "Se guarda, pero caduca al instante, así que se comprueba.", unclear: "Lo decide la caché, salvo que haya una cabecera Expires.", not: "No se guarda.",
    browser: "Navegador", cdn: "CDN y proxies",
  },
};

export default {
  name: { en: "Cache-Control explained", es: "Entender Cache-Control" },
  about: { en: "What a Cache-Control header does in browsers and CDNs, and its mistakes", es: "Qué hace una cabecera Cache-Control en navegadores y CDN, y sus errores" },
  category: "web",
  fields: [{ id: "text", type: "text", label: { en: "Header", es: "Cabecera" }, example: "Cache-Control: public, max-age=3600, stale-while-revalidate=60" }],
  run({ text }, lang) {
    const t = TEXT[lang], body = text.trim().replace(/^cache-control\s*:/i, "");
    // Commas inside quotes belong to the value, as in no-cache="set-cookie, x-id".
    const parts = body.match(/(?:"[^"]*"|[^,"]|")+/g)?.map((part) => part.trim()).filter(Boolean) || [];
    if (!parts.length) throw fail("Type a header such as max-age=3600, public.", "Escribe una cabecera como max-age=3600, public.");
    const found = {}, meaning = [], warnings = [];
    if (/;/.test(body.replace(/"[^"]*"/g, ""))) warnings.push(t.semicolon);
    for (const part of parts) {
      const at = part.indexOf("="), name = (at < 0 ? part : part.slice(0, at)).trim().toLowerCase(), value = at < 0 ? null : part.slice(at + 1).trim().replace(/^"(.*)"$/, "$1");
      if (!Object.hasOwn(DIRECTIVES, name)) { meaning.push(t.unknown(part)); continue; }
      const [en, es, timed, bare] = DIRECTIVES[name], words = { en, es }[lang];
      if (name in found) { warnings.push(t.repeated(name)); continue; }
      if (timed) {
        if (value === null && bare) meaning.push(`${name}: ${bare[lang === "es" ? 1 : 0]}`);
        else if (!/^\d+$/.test(value ?? "")) { warnings.push(t.number(name)); continue; } else meaning.push(`${name}: ${words.replace("{t}", duration(Number(value), lang))}`);
      } else if (value && (name === "no-cache" || name === "private")) { meaning.push(t.fields(name, value)); continue; } else {
        if (value !== null) warnings.push(t.extra(name));
        meaning.push(`${name}: ${words}`);
      }
      found[name] = timed ? Number(value) : true;
    }
    const has = (name) => name in found, request = ["max-stale", "min-fresh", "only-if-cached"].some(has);
    // With must-understand, no-store is only for older caches.
    const never = has("no-store") && !has("must-understand");
    if (never && Object.keys(found).length > 1) warnings.push(t.noStore);
    if (has("public") && has("private")) warnings.push(t.both);
    if (has("private") && has("s-maxage")) warnings.push(t.shared);
    if (has("immutable") && !has("max-age") && !never) warnings.push(t.immutable);
    if (!request && !never && !has("max-age") && !has("s-maxage") && !has("no-cache")) warnings.push(t.missing);
    const effect = (age) => (never ? t.never : has("no-cache") ? t.always : age === undefined ? t.unclear : age ? t.fresh(duration(age, lang)) : t.zero);
    return [
      ...(request ? [] : [{ label: { en: "In short", es: "En resumen" }, value: `${t.browser}: ${effect(found["max-age"])}\n${t.cdn}: ${has("private") && !never ? t.not : effect(found["s-maxage"] ?? found["max-age"])}` }]),
      ...(meaning.length ? [{ label: { en: "Each directive", es: "Cada directiva" }, value: meaning.join("\n") }] : []),
      ...(warnings.length ? [{ label: { en: "To review", es: "Para revisar" }, value: warnings.join("\n") }] : []),
    ];
  },
};
