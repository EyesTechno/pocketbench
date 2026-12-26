import { fail } from "./fail.js";

// Reads what goes inside $'...'. \x and octal are bytes, so an ñ may take two of them.
const LETTER = { a: "\x07", b: "\b", e: "\x1b", E: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", "'": "'", '"': '"', "?": "?" };
const ansi = (raw) => raw.replace(/((?:\\x[\da-fA-F]{1,2}|\\[0-7]{1,3})+)|\\u([\da-fA-F]{1,4})|\\U([\da-fA-F]{1,8})|\\([^])/g, (all, bytes, unit, point, letter) => {
  if (bytes) return new TextDecoder().decode(Uint8Array.from(bytes.match(/x[\da-fA-F]+|[0-7]+/g), (b) => (b[0] === "x" ? parseInt(b.slice(1), 16) : parseInt(b, 8))));
  if (unit) return String.fromCharCode(parseInt(unit, 16));
  if (point) return parseInt(point, 16) > 0x10ffff ? "\ufffd" : String.fromCodePoint(parseInt(point, 16));
  return LETTER[letter] ?? all;
});

// Splits a command as a POSIX shell does.
function split(text) {
  const words = [];
  let word = null, i = 0;
  const open = () => fail("There is a quote that never closes.", "Hay unas comillas que no se cierran.");
  while (i < text.length) {
    const c = text[i];
    if (c === "\\") {
      const next = /^\\(\r?\n)?/.exec(text.slice(i, i + 3));
      if (next[1]) i += next[0].length; else { word = (word ?? "") + (text[i + 1] ?? ""); i += 2; }
    } else if (c === "'" || (c === "$" && text[i + 1] === "'")) {
      const special = c === "$";
      let end = i + (special ? 2 : 1);
      const from = end;
      while (end < text.length && text[end] !== "'") end += special && text[end] === "\\" ? 2 : 1;
      if (end >= text.length) throw open();
      const raw = text.slice(from, end);
      word = (word ?? "") + (special ? ansi(raw) : raw);
      i = end + 1;
    } else if (c === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      if (end >= text.length) throw open();
      word = (word ?? "") + text.slice(i + 1, end).replace(/\\(\r?\n|["\\$`])/g, (_, e) => (e.endsWith("\n") ? "" : e));
      i = end + 1;
    } else if (/\s/.test(c)) { if (word !== null) words.push(word); word = null; i++; }
    else if (/[|;&<>]/.test(c)) throw fail(`Leave only the curl command: "${c}" is outside quotes.`, `Deja solo la orden de curl: «${c}» está fuera de las comillas.`);
    else { word = (word ?? "") + c; i++; }
  }
  if (word !== null) words.push(word);
  return words;
}

const LETTERS = { X: "request", H: "header", d: "data", u: "user", b: "cookie", A: "user-agent", e: "referer", F: "form", I: "head", G: "get", L: "location", o: "output", m: "max-time", k: "insecure", x: "proxy", w: "write-out", s: "silent", S: "show-error", v: "verbose", i: "include", f: "fail", g: "globoff", N: "no-buffer", O: "remote-name", T: "upload-file" };
const WITH_VALUE = new Set(["request", "header", "data", "data-raw", "data-binary", "data-ascii", "data-urlencode", "json", "user", "cookie", "user-agent", "referer", "form", "form-string", "url", "output", "max-time", "connect-timeout", "proxy", "write-out", "upload-file", "retry", "oauth2-bearer"]);
const IGNORED = new Set(["location", "silent", "show-error", "verbose", "include", "fail", "globoff", "no-buffer", "remote-name", "compressed", "output", "write-out", "connect-timeout", "retry", "http1.1", "http2", "no-progress-meter", "progress-bar", "fail-with-body"]);

function options(words) {
  const list = [], rest = [...words];
  while (rest.length) {
    const w = rest.shift();
    const value = (name) => { if (!rest.length) throw fail(`${name} needs a value.`, `A ${name} le falta un valor.`); return rest.shift(); };
    const unknown = (name) => fail(`This tool does not know the option ${name}.`, `Esta herramienta no conoce la opción ${name}.`);
    if (w.startsWith("--")) { const name = w.slice(2); if (WITH_VALUE.has(name)) list.push([name, value(w)]); else if (IGNORED.has(name) || ["get", "head", "insecure"].includes(name)) list.push([name]); else throw unknown(w); }
    else if (w.length > 1 && w[0] === "-") for (let i = 1; i < w.length; i++) {
      const name = LETTERS[w[i]];
      if (!name) throw unknown(`-${w[i]}`);
      if (!WITH_VALUE.has(name)) { list.push([name]); continue; }
      list.push([name, w.slice(i + 1) || value(`-${w[i]}`)]); break;
    } else list.push(["url", w]);
  }
  return list;
}

// Reads value;type=...;filename=... from -F. Quotes keep a ; inside the value.
function part(text) {
  let at = 0;
  const word = () => {
    const quoted = /\s*"((?:\\[^]|[^"\\])*)"[^;]*/y;
    quoted.lastIndex = at;
    const m = quoted.exec(text), end = m ? quoted.lastIndex : (text.indexOf(";", at) + 1 || text.length + 1) - 1, raw = text.slice(at, end);
    at = end + 1;
    return m ? m[1].replace(/\\(["\\])/g, "$1") : raw;
  };
  const out = { value: word() };
  while (at < text.length) {
    const m = /^\s*(type|filename|headers|encoder)=/i.exec(text.slice(at));
    if (m) { at += m[0].length; out[m[1].toLowerCase()] = word(); } else {
      // What follows a type, such as charset=utf-8, belongs to it. curl drops anything else.
      const more = word();
      if (out.type) out.type += `;${more}`;
    }
  }
  return out;
}

const utf8 = (s) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));

export default {
  name: { en: "curl to fetch", es: "curl a fetch" },
  about: { en: "Turn a curl command into JavaScript code with fetch", es: "Convierte una orden de curl en código JavaScript con fetch" },
  category: "web",
  file: "request.js",
  fields: [{ id: "text", type: "textarea", label: { en: "curl command", es: "Orden de curl" }, example: "curl https://api.example.com/items \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\": \"Ada\"}'" }],
  run({ text }, lang = "en") {
    const words = split(text.trim().replace(/^\$\s+/, ""));
    if (words.shift() !== "curl") throw fail("The command has to start with curl.", "La orden tiene que empezar por curl.");
    const headers = [], form = [], notes = [], es = lang === "es";
    let body = null, url, method, user, bearer, globs = true, get = false, head = false, seconds = 0;
    const has = (name) => headers.some(([k]) => k.toLowerCase() === name.toLowerCase());
    const later = new Map(), removed = new Set(), cookies = [];
    // curl puts & between the pieces, except before those of --json.
    const add = (piece, gap = "&") => { body = (body ? body + gap : "") + piece; };
    const noFile = () => fail("fetch cannot read a file by its name. Put its contents in the command.", "fetch no puede leer un archivo por su nombre. Pon su contenido en la orden.");
    for (const [name, v] of options(words)) {
      if (name === "url") { if (url) throw fail("There is more than one address.", "Hay más de una dirección."); url = v; }
      else if (name === "request") method = v;
      else if (name === "header") {
        const m = /^([^:;]+)(?::\s*([^]*)|;)$/.exec(v);
        if (!m) throw fail(`"${v}" is not a header such as Name: value.`, `«${v}» no es una cabecera del tipo Nombre: valor.`);
        // "Name:" removes the header in curl; "Name;" sends it empty.
        if (m[2] === "") removed.add(m[1].trim().toLowerCase()); else headers.push([m[1].trim(), (m[2] ?? "").trim()]);
      } else if (name === "data-raw") add(v);
      else if (["data", "data-binary", "data-ascii", "json"].includes(name)) {
        if (v.startsWith("@")) throw noFile();
        add(v, name === "json" ? "" : "&");
        if (name === "json") later.set("Content-Type", "application/json").set("Accept", "application/json");
      } else if (name === "data-urlencode") {
        // The first = separates the name, even after an @. Without any =, what follows an @ is a file.
        const m = /^([^=]*)=([^]*)$/.exec(v);
        if (!m && v.includes("@")) throw noFile();
        const coded = encodeURIComponent(m ? m[2] : v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
        add(m?.[1] ? `${m[1]}=${coded}` : coded);
      } else if (name === "form" || name === "form-string") {
        const at = v.indexOf("=");
        if (at < 1) throw fail(`"${v}" is not a form field such as name=value.`, `«${v}» no es un campo del tipo nombre=valor.`);
        if (name === "form" && /^[@<]/.test(v.slice(at + 1))) throw noFile();
        const field = name === "form" ? part(v.slice(at + 1)) : { value: v.slice(at + 1) };
        if (field.headers !== undefined || field.encoder !== undefined) throw fail("fetch cannot add headers or an encoder to a form field.", "fetch no puede añadir cabeceras ni un codificador a un campo de formulario.");
        if (field.type && field.filename === undefined) notes.push(es ? `fetch añade filename="blob" al campo ${v.slice(0, at)}: solo así puede llevar un tipo.` : `fetch adds filename="blob" to the field ${v.slice(0, at)}: it is the only way to give it a type.`);
        form.push([v.slice(0, at), field]);
      } else if (name === "user") user = v;
      else if (name === "oauth2-bearer") bearer = v;
      else if (name === "cookie") { if (!v.includes("=")) throw noFile(); cookies.push(v); }
      else if (name === "user-agent") later.set("User-Agent", v);
      else if (name === "referer") later.set("Referer", v);
      else if (name === "globoff") globs = false;
      else if (name === "get") get = true;
      else if (name === "head") head = true;
      else if (name === "max-time") { seconds = Number(v); if (!(seconds >= 0)) throw fail("--max-time needs a number of seconds.", "--max-time necesita un número de segundos."); }
      else if (name === "insecure") notes.push(es ? "fetch siempre comprueba el certificado: no hay equivalente de --insecure." : "fetch always checks the certificate: there is no equivalent of --insecure.");
      else if (!IGNORED.has(name)) throw fail(`fetch has no equivalent of --${name}.`, `fetch no tiene equivalente de --${name}.`);
    }
    if (!url) throw fail("The address is missing.", "Falta la dirección.");
    if (body !== null && form.length) throw fail("Use either data or a form, not both.", "Usa datos o un formulario, no los dos.");
    if (!/^[a-z][a-z\d+.-]*:\/\//i.test(url)) url = `http://${url}`;
    // curl turns {a,b} and [1-3] into several addresses. An IPv6 address and [] stay as they are, and so does what follows a \\.
    if (globs) {
      if (/[{}[\]]/.test(url.replace(/\\[{}[\]]|\[\]|(?<=^[^/]*\/\/(?:[^/?#]*@)?)\[[\da-f:.]+(?:%[^\]]*)?\]/gi, ""))) throw fail("curl uses { } and [ ] in an address to make several. Write a single address, or add -g if they are part of it.", "curl usa { } y [ ] en una dirección para crear varias. Escribe una sola, o añade -g si forman parte de ella.");
      url = url.replace(/\\([{}[\]])/g, "$1");
    }
    // fetch refuses an address with a password.
    const login = /^([^/]*\/\/)([^/?#]*)@/.exec(url);
    if (login) {
      url = login[1] + url.slice(login[0].length);
      if (user === undefined && login[2]) try { user = decodeURIComponent(login[2]); } catch { user = login[2]; }
    }
    // curl joins the cookies; of any other repeated option it keeps the last one. A token wins over a password.
    if (cookies.length) later.set("Cookie", cookies.join(";"));
    if (bearer !== undefined) later.set("Authorization", `Bearer ${bearer}`);
    else if (user !== undefined) later.set("Authorization", `Basic ${utf8(user.includes(":") ? user : `${user}:`)}`);
    // Values written by hand in -H win over the ones other options add.
    for (const [k, v] of later) if (!has(k) && !removed.has(k.toLowerCase())) headers.push([k, v]);
    if (get && body !== null) {
      const hash = url.indexOf("#"), base = hash < 0 ? url : url.slice(0, hash);
      url = base + (base.includes("?") ? "&" : "?") + body + (hash < 0 ? "" : url.slice(hash)); body = null;
    }
    // For a text, fetch adds a Content-Type of its own; for bytes, none.
    const untyped = body !== null && !has("Content-Type") && removed.has("content-type");
    if (untyped) notes.push(es ? "El cuerpo va en bytes para que fetch no añada un Content-Type." : "The body goes as bytes so that fetch does not add a Content-Type.");
    if (body !== null && !has("Content-Type") && !untyped) headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
    method = method || (head ? "HEAD" : body !== null || form.length ? "POST" : "GET");
    if (/^(get|head)$/i.test(method) && (body !== null || form.length)) throw fail(`fetch cannot send data with ${method}.`, `fetch no puede enviar datos con ${method}.`);
    if (headers.some(([k]) => /^(cookie|referer|host|origin|content-length|accept-encoding|connection)$/i.test(k))) notes.push(es ? "El navegador ignora algunas de estas cabeceras. Funcionan en Node.js y similares." : "Browsers ignore some of these headers. They work in Node.js and similar.");
    const q = (s) => JSON.stringify(s), lines = [];
    if (method !== "GET") lines.push(`  method: ${q(method)},`);
    const names = headers.map(([k]) => k.toLowerCase()), twice = new Set(names).size < names.length;
    // An array keeps headers that appear more than once.
    if (headers.length) lines.push(twice ? "  headers: [" : "  headers: {", ...headers.map(([k, v]) => (twice ? `    [${q(k)}, ${q(v)}],` : `    ${q(k)}: ${q(v)},`)), twice ? "  ]," : "  },");
    let json;
    if (body !== null) {
      const type = headers.find(([k]) => k.toLowerCase() === "content-type")?.[1];
      // Only when nothing changes: big numbers and repeated keys would.
      try { const value = JSON.parse(body); if (/json/i.test(type) && typeof value === "object" && JSON.stringify(value) === body.replace(/("(?:\\[^]|[^"\\])*")|\s+/g, "$1")) json = JSON.stringify(value, null, 2).replace(/\n/g, "\n  "); } catch { /* sent as text */ }
      lines.push(json ? `  body: JSON.stringify(${json}),` : untyped ? `  body: new TextEncoder().encode(${q(body)}),` : `  body: ${q(body)},`);
    }
    if (form.length) lines.push("  body: form,");
    if (seconds) lines.push(`  signal: AbortSignal.timeout(${Math.round(seconds * 1000)}),`);
    return [
      ...notes.map((n) => `// ${n}`),
      ...(form.length ? ["const form = new FormData();", ...form.map(([k, { value, type, filename }]) => `form.append(${q(k)}, ${type || filename !== undefined ? `new Blob([${q(value)}]${type ? `, { type: ${q(type)} }` : ""})` : q(value)}${filename === undefined ? "" : `, ${q(filename)}`});`), ""] : []),
      lines.length ? `const response = await fetch(${q(url)}, {\n${lines.join("\n")}\n});` : `const response = await fetch(${q(url)});`,
      ...(method.toUpperCase() === "HEAD" ? ["console.log(response.status, [...response.headers]);"] : ["console.log(response.status, await response.text());"]),
    ].join("\n");
  },
};
