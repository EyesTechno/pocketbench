import { duration } from "./time-words.js";
import { fail } from "./fail.js";

// The texts of the ones with `isTimed` hold {t}, the time that they take. `alone` is what one means without its time.
const DIRECTIVES = {
  "no-store": {
    en: "Nobody may keep a copy.",
    es: "Nadie puede guardar una copia.",
  },
  "no-cache": {
    en: "A copy may be kept, but it must be checked with the server before every use.",
    es: "Se puede guardar una copia, pero hay que comprobarla con el servidor antes de cada uso.",
  },
  private: {
    en: "Only the person's browser may keep it, not CDNs or proxies.",
    es: "Solo puede guardarla el navegador de cada persona, no las CDN ni los proxies.",
  },
  public: {
    en: "CDNs and proxies may keep it too, even if the request was signed in.",
    es: "También pueden guardarla las CDN y los proxies, aunque la petición llevara credenciales.",
  },
  "max-age": {
    en: "It is fresh for {t}.",
    es: "Es reciente durante {t}.",
    isTimed: true,
  },
  "s-maxage": {
    en: "CDNs and proxies treat it as fresh for {t}, whatever max-age says.",
    es: "Las CDN y los proxies la consideran reciente durante {t}, diga lo que diga max-age.",
    isTimed: true,
  },
  "must-revalidate": {
    en: "Once old, it must be checked with the server. It is never served old, even if the server is down.",
    es:
      "Cuando deja de ser reciente, hay que comprobarla con el servidor. Nunca se sirve antigua, ni con el " +
      "servidor caído.",
  },
  "proxy-revalidate": {
    en: "Like must-revalidate, but only for CDNs and proxies.",
    es: "Como must-revalidate, pero solo para CDN y proxies.",
  },
  "must-understand": {
    en: "Keep it only if the cache knows the rules of its status code. Send no-store too, for older caches.",
    es:
      "Guárdala solo si la caché conoce las reglas de su código de estado. Envía también no-store, para cachés " +
      "antiguas.",
  },
  "no-transform": {
    en: "Proxies must not change it, for example by compressing images.",
    es: "Los proxies no pueden cambiarla, por ejemplo comprimiendo imágenes.",
  },
  immutable: {
    en: "While fresh it never changes, so reloading the page does not check it again.",
    es: "Mientras es reciente no cambia, así que recargar la página no vuelve a comprobarla.",
  },
  "stale-while-revalidate": {
    en: "For {t} more, the old copy is served while a new one is fetched.",
    es: "Durante {t} más, se sirve la copia antigua mientras se pide una nueva.",
    isTimed: true,
  },
  "stale-if-error": {
    en: "For {t} more, the old copy may be served if the server fails.",
    es: "Durante {t} más, se puede servir la copia antigua si el servidor falla.",
    isTimed: true,
  },
  "max-stale": {
    en: "In a request: a copy that is up to {t} old is fine.",
    es: "En una petición: vale una copia caducada hace como mucho {t}.",
    isTimed: true,
    alone: { en: "In a request: any old copy is fine.", es: "En una petición: vale cualquier copia caducada." },
  },
  "min-fresh": {
    en: "In a request: it must still be fresh for {t}.",
    es: "En una petición: debe seguir siendo reciente durante {t}.",
    isTimed: true,
  },
  "only-if-cached": {
    en: "In a request: answer only from the cache, or with a 504.",
    es: "En una petición: responde solo desde la caché, o con un 504.",
  },
};

const TEXT = {
  en: {
    unknown: (name) => `${name}: not a known directive. Caches ignore it.`,
    number: (name) => `${name} needs a whole number of seconds, such as ${name}=3600.`,
    repeated: (name) => `${name} appears more than once.`,
    extra: (name) => `${name} does not take a value.`,
    fields: (name, value) => `${name}="${value}": applies only to these headers: ${value}.`,
    semicolon: "Separate directives with commas, not semicolons.",
    noStore: "no-store already forbids any copy, so the rest has no effect.",
    both: "public and private contradict each other.",
    shared: "s-maxage has no effect with private, because no CDN or proxy may keep it.",
    immutable: "immutable needs a max-age to have an effect.",
    missing: "There is no max-age: each cache may decide how long it lasts. Add one, or no-cache.",
    never: "Never kept.",
    always: "Kept, but checked every time.",
    fresh: (time) => `Used without asking for ${time}, then checked.`,
    zero: "Kept, but it is old at once, so it is checked.",
    unclear: "The cache decides, unless there is an Expires header.",
    not: "Not kept.",
    browser: "Browser",
    cdn: "CDNs and proxies",
  },
  es: {
    unknown: (name) => `${name}: no es una directiva conocida. Las cachés la ignoran.`,
    number: (name) => `${name} necesita un número entero de segundos, como ${name}=3600.`,
    repeated: (name) => `${name} aparece más de una vez.`,
    extra: (name) => `${name} no lleva valor.`,
    fields: (name, value) => `${name}="${value}": se aplica solo a estas cabeceras: ${value}.`,
    semicolon: "Separa las directivas con comas, no con punto y coma.",
    noStore: "no-store ya prohíbe cualquier copia, así que el resto no tiene efecto.",
    both: "public y private se contradicen.",
    shared: "s-maxage no tiene efecto con private, porque ninguna CDN ni proxy puede guardarla.",
    immutable: "immutable necesita un max-age para tener efecto.",
    missing: "No hay max-age: cada caché puede decidir cuánto dura. Añade uno, o no-cache.",
    never: "Nunca se guarda.",
    always: "Se guarda, pero se comprueba siempre.",
    fresh: (time) => `Se usa sin preguntar durante ${time}; después se comprueba.`,
    zero: "Se guarda, pero caduca al instante, así que se comprueba.",
    unclear: "Lo decide la caché, salvo que haya una cabecera Expires.",
    not: "No se guarda.",
    browser: "Navegador",
    cdn: "CDN y proxies",
  },
};

// Splits "max-age=60" into its name and its value, which is undefined if there is none.
function readPart(part) {
  const [name, ...rest] = part.split("=");
  const value = rest.length ? rest.join("=").trim() : undefined;
  return { name: name.trim().toLowerCase(), value: value?.replace(/^"(.*)"$/, "$1") };
}

// Reads the directives. `found` has the ones that count, with their time or true.
function readDirectives(parts, lang) {
  const words = TEXT[lang];
  const found = {};
  const meaning = [];
  const warnings = [];
  for (const part of parts) {
    const { name, value } = readPart(part);
    if (!Object.hasOwn(DIRECTIVES, name)) {
      meaning.push(words.unknown(part));
      continue;
    }
    if (name in found) {
      warnings.push(words.repeated(name));
      continue;
    }
    const { isTimed, alone, [lang]: text } = DIRECTIVES[name];
    if (isTimed && value === undefined && alone) {
      meaning.push(`${name}: ${alone[lang]}`);
      found[name] = true;
    } else if (isTimed && /^\d+$/.test(value ?? "")) {
      found[name] = Number(value);
      meaning.push(`${name}: ${text.replace("{t}", duration(found[name], lang))}`);
    } else if (isTimed) {
      warnings.push(words.number(name));
    } else if (value && (name === "no-cache" || name === "private")) {
      // It is only about some headers, not about the whole answer.
      meaning.push(words.fields(name, value));
    } else {
      if (value !== undefined) warnings.push(words.extra(name));
      meaning.push(`${name}: ${text}`);
      found[name] = true;
    }
  }
  return { found, meaning, warnings };
}

// With must-understand, no-store is only for older caches.
const isNeverKept = (found) => "no-store" in found && !("must-understand" in found);
const isRequest = (found) => ["max-stale", "min-fresh", "only-if-cached"].some((name) => name in found);

// The directives that make no sense together, or that need another one.
function findMistakes(found, words) {
  const has = (name) => name in found;
  const isNever = isNeverKept(found);
  const hasRule = has("max-age") || has("s-maxage") || has("no-cache");
  const mistakes = [];
  if (isNever && Object.keys(found).length > 1) mistakes.push(words.noStore);
  if (has("public") && has("private")) mistakes.push(words.both);
  if (has("private") && has("s-maxage")) mistakes.push(words.shared);
  if (has("immutable") && !has("max-age") && !isNever) mistakes.push(words.immutable);
  if (!isRequest(found) && !isNever && !hasRule) mistakes.push(words.missing);
  return mistakes;
}

// What a cache does with an answer that is fresh for `age` seconds.
function describeEffect(found, age, lang) {
  const words = TEXT[lang];
  if (isNeverKept(found)) return words.never;
  if ("no-cache" in found) return words.always;
  if (age === undefined) return words.unclear;
  return age ? words.fresh(duration(age, lang)) : words.zero;
}

function summarize(found, lang) {
  const words = TEXT[lang];
  const browser = describeEffect(found, found["max-age"], lang);
  const isPrivate = "private" in found && !isNeverKept(found);
  const shared = isPrivate ? words.not : describeEffect(found, found["s-maxage"] ?? found["max-age"], lang);
  return `${words.browser}: ${browser}\n${words.cdn}: ${shared}`;
}

// What the header says, also as nginx, Apache or a JavaScript object write it.
function findDirectives(text) {
  const value = text
    .trim()
    .replace(/^(?:add_header|header\s+(?:always\s+)?set)\s+/i, "")
    .replace(/^["']?cache-control["']?\s*:?\s*/i, "");
  return /^(["'])(.*)\1(?:\s+always)?\s*[;,]?$/.exec(value)?.[2] ?? value;
}

export default {
  name: { en: "Cache-Control explained", es: "Entender Cache-Control" },
  about: {
    en: "What a Cache-Control header does in browsers and CDNs, and its mistakes",
    es: "Qué hace una cabecera Cache-Control en navegadores y CDN, y sus errores",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Header", es: "Cabecera" },
      example: "Cache-Control: public, max-age=3600, stale-while-revalidate=60",
    },
  ],

  run({ text }, lang) {
    const body = findDirectives(text);
    // Commas inside quotes belong to the value, as in no-cache="set-cookie, x-id".
    const pieces = body.match(/(?:"[^"]*"|[^,"]|")+/g) || [];
    const parts = pieces.map((piece) => piece.trim()).filter(Boolean);
    if (!parts.length) {
      throw fail("Type a header such as max-age=3600, public.", "Escribe una cabecera como max-age=3600, public.");
    }
    const { found, meaning, warnings } = readDirectives(parts, lang);
    warnings.push(...findMistakes(found, TEXT[lang]));
    if (/;/.test(body.replace(/"[^"]*"/g, ""))) warnings.unshift(TEXT[lang].semicolon);

    const results = [];
    const show = (en, es, value) => results.push({ label: { en, es }, value });
    if (!isRequest(found)) show("In short", "En resumen", summarize(found, lang));
    if (meaning.length) show("Each directive", "Cada directiva", meaning.join("\n"));
    if (warnings.length) show("To review", "Para revisar", warnings.join("\n"));
    return results;
  },
};
