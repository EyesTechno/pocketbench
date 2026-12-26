import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";

// Reads YAML 1.2 with the core schema: no and yes are text, not booleans.
// Not supported: keys that are lists or maps ("? "), and tags other than the basic !!str, !!int...
const ESCAPES = { 0: "\0", a: "\x07", b: "\b", t: "\t", "\t": "\t", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1b", " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\x85", _: "\xa0", L: "\u2028", P: "\u2029" };
const MAX_VALUES = 1e6;
const isSpace = (c) => c === " " || c === "\t";
const isEnd = (c) => c === undefined || c === "\n" || isSpace(c);
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && !JSON.isRawJSON?.(v);

function resolve(text) {
  if (/^(?:|~|null|Null|NULL)$/.test(text)) return null;
  if (/^(?:true|True|TRUE)$/.test(text)) return true;
  if (/^(?:false|False|FALSE)$/.test(text)) return false;
  if (/^[-+]?\d+$/.test(text)) return parseJson(text.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1"));
  if (/^0o[0-7]+$|^0x[\da-f]+$/i.test(text)) return parseJson(String(BigInt(text)));
  if (/^[-+]?(?:\.\d+|\d+(?:\.\d*)?)(?:e[-+]?\d+)?$/i.test(text)) return parseJson(text.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1").replace(/^(-?)\./, "$10.").replace(/\.(?!\d)/, ""));
  if (/^(?:[-+]?\.inf|\.nan)$/i.test(text)) throw fail(`JSON has no way to write ${text}.`, `JSON no tiene forma de escribir ${text}.`);
  return text;
}

export function parseYaml(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?|(?<!\n)$/g, "\n");
  let at = 0, count = 0, anchors = new Map();

  const column = () => at - (text.lastIndexOf("\n", at - 1) + 1);
  const wrong = (en, es) => { const line = text.slice(0, at).split("\n").length; return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`); };
  const add = (n) => { count += n; if (count > MAX_VALUES) throw wrong("the document has too many values.", "el documento tiene demasiados valores."); };
  const marker = (i = at) => (i === 0 || text[i - 1] === "\n") && /^(?:---|\.\.\.)$/.test(text.slice(i, i + 3)) && isEnd(text[i + 3]);

  // Moves to the next token, over spaces, line breaks and comments.
  function skip() {
    let fresh = at === 0 || text[at - 1] === "\n", tab = false;
    for (;;) {
      const c = text[at];
      if (c === "\n") { at++; fresh = true; tab = false; }
      else if (isSpace(c)) { tab ||= c === "\t" && fresh; fresh = false; at++; }
      else if (c === "#" && (at === 0 || isSpace(text[at - 1]) || text[at - 1] === "\n")) { const end = text.indexOf("\n", at); at = end < 0 ? text.length : end; }
      else return tab && c !== undefined;
    }
  }
  const next = () => { if (skip()) throw wrong("tabs cannot be used to indent.", "no se puede sangrar con tabuladores."); };
  // After a value, only a comment can follow on the same line.
  function endLine() {
    const start = at;
    while (isSpace(text[at])) at++;
    if (at >= text.length || text[at] === "\n" || (text[at] === "#" && at > start)) return;
    throw wrong(`unexpected text: ${text.slice(at, at + 20).split("\n")[0]}`, `texto inesperado: ${text.slice(at, at + 20).split("\n")[0]}`);
  }

  const starts = (i, flow) => { const c = text[i], after = text[i + 1]; return !isEnd(c) && (!"-?:,[]{}#&*!|>'\"%@`".includes(c) || ("-?:".includes(c) && !isEnd(after) && !(flow && ",[]{}".includes(after)))); };
  // The end of a plain text on this line, without the spaces after it.
  function plainEnd(i, flow) {
    let end = i;
    for (; i < text.length && text[i] !== "\n"; i++) {
      const c = text[i];
      if (c === ":" && (isEnd(text[i + 1]) || (flow && ",[]{}".includes(text[i + 1])))) break;
      if (c === "#" && isSpace(text[i - 1])) break;
      if (flow && ",[]{}".includes(c)) break;
      if (!isSpace(c)) end = i + 1;
    }
    return end;
  }
  function plain(parent, flow) {
    if (!starts(at, flow)) throw wrong(`a value cannot start with ${text[at] ?? "nothing"}. Put it in quotes.`, `un valor no puede empezar por ${text[at] ?? "nada"}. Ponlo entre comillas.`);
    let end = plainEnd(at, flow), out = text.slice(at, end);
    at = end;
    for (;;) {
      // The text goes on in the next lines while they are indented.
      let i = at, breaks = 0;
      while (isSpace(text[i]) || text[i] === "\n") { if (text[i] === "\n") breaks++; i++; }
      if (!breaks || i >= text.length || text[i] === "#" || i - (text.lastIndexOf("\n", i - 1) + 1) <= parent || marker(i) || (flow && (",[]{}".includes(text[i]) || (text[i] === ":" && !starts(i, flow))))) return out;
      end = plainEnd(i, flow);
      if (!flow) { let j = end; while (isSpace(text[j])) j++; if (text[j] === ":" && isEnd(text[j + 1])) { at = i; throw wrong("this key is not aligned with the others.", "esta clave no está alineada con las demás."); } }
      if (end === i) return out;
      out += (breaks > 1 ? "\n".repeat(breaks - 1) : " ") + text.slice(i, end);
      at = end;
    }
  }
  function quoted() {
    const mark = text[at], start = at++;
    let out = "";
    // Line breaks inside quotes are folded, as in plain text.
    const fold = () => { let breaks = 0; while (isSpace(text[at]) || text[at] === "\n") { if (text[at] === "\n") { breaks++; if (marker(at + 1)) { at = start; throw wrong("a quote never closes.", "hay unas comillas sin cerrar."); } } at++; } return breaks; };
    for (;;) {
      const c = text[at];
      if (c === undefined) { at = start; throw wrong("a quote never closes.", "hay unas comillas sin cerrar."); }
      if (c === mark && mark === "'" && text[at + 1] === "'") { out += "'"; at += 2; continue; }
      if (c === mark) { at++; return out; }
      if (isSpace(c) || c === "\n") {
        const from = at, breaks = fold();
        out += breaks ? (breaks > 1 ? "\n".repeat(breaks - 1) : " ") : text.slice(from, at);
      } else if (c === "\\" && mark === '"') {
        const code = /^\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|U([\da-fA-F]{8}))/.exec(text.slice(at, at + 10)), n = code && parseInt(code[1] || code[2] || code[3], 16);
        if (text[at + 1] === "\n") { at++; const breaks = fold(); out += "\n".repeat(breaks - 1); } else if (code && n <= 0x10ffff) { out += String.fromCodePoint(n); at += code[0].length; } else if (Object.hasOwn(ESCAPES, text[at + 1] ?? "x")) { out += ESCAPES[text[at + 1]]; at += 2; } else throw wrong(`${text.slice(at, at + 2)} is not a valid escape.`, `${text.slice(at, at + 2)} no es un escape válido.`);
      } else { out += c; at++; }
    }
  }
  function block(parent) {
    const folded = text[at] === ">", head = /^[|>](?:([1-9])([-+])?|([-+])([1-9])?)?/.exec(text.slice(at, at + 3)), size = Number(head[1] || head[4]), chomp = head[2] || head[3];
    at += head[0].length; endLine();
    at = text.indexOf("\n", at) + 1;
    let indent = size ? Math.max(parent, 0) + size : undefined, out = "", blank = 0, more = false, any = false;
    let widest = 0;
    while (at < text.length) {
      const end = text.indexOf("\n", at);
      let spaces = 0;
      while (text[at + spaces] === " " && (indent === undefined || spaces < indent)) spaces++;
      if (at + spaces === end) { widest = Math.max(widest, spaces); blank++; at = end + 1; continue; }
      if (spaces <= parent || marker()) break;
      if (indent === undefined) {
        if (widest > spaces) throw wrong("the blank lines above have more spaces than this one.", "las líneas en blanco de arriba tienen más espacios que esta.");
        indent = spaces;
      }
      if (spaces < indent) break;
      const line = text.slice(at + indent, end), deep = isSpace(line[0]);
      out += !folded || deep || more ? "\n".repeat(blank + (any ? 1 : 0)) : blank ? "\n".repeat(blank) : any ? " " : "";
      out += line; more = deep; any = true; blank = 0;
      at = end + 1;
    }
    if (chomp === "+") out += "\n".repeat(blank + (any ? 1 : 0)); else if (chomp !== "-" && any) out += "\n";
    at--; // The callers expect to be at the end of a line.
    return out;
  }

  const name = () => { const found = /^[^\s,[\]{}]+/.exec(text.slice(at + 1, at + 200))?.[0]; if (!found) throw wrong("a name is missing after & or *.", "falta un nombre después de & o *."); at += found.length + 1; return found; };
  function alias() {
    const start = at, key = name();
    if (!anchors.has(key)) { at = start; throw wrong(`*${key} is not defined before.`, `*${key} no está definido antes.`); }
    const { value, size } = anchors.get(key);
    add(size);
    return value;
  }
  // Reads &anchor and !!tag. Returns a function that applies them to the value.
  function properties() {
    let anchor, tag;
    const before = count;
    while (text[at] === "&" || text[at] === "!") {
      if (text[at] === "&") anchor = name();
      else {
        tag = /^!\S*/.exec(text.slice(at, at + 200))[0];
        if (!/^!!(?:str|int|float|bool|null|map|seq)$/.test(tag)) throw wrong(`JSON has nothing like the tag ${tag}.`, `JSON no tiene nada como la etiqueta ${tag}.`);
        at += tag.length;
      }
      while (isSpace(text[at])) at++;
    }
    return { tag, done: (value) => { if (anchor) anchors.set(anchor, { value, size: count - before + 1 }); return value; } };
  }
  const scalar = (value, tag) => (tag === "!!str" ? value : resolve(value));

  // In quotes, or with !!str, "<<" is a normal key.
  function put(map, key, value, literal) {
    if (key === "<<" && !literal && (isMap(value) || (Array.isArray(value) && value.length && value.every(isMap)))) {
      // The keys written in the map itself win over the merged ones.
      map.merged.push(...[value].flat());
      return;
    }
    if (map.own.has(key)) throw wrong(`the key "${key}" appears twice.`, `la clave "${key}" está repetida.`);
    map.own.set(key, value);
  }
  const newMap = () => ({ own: new Map(), merged: [] });
  const finish = ({ own, merged }) => Object.fromEntries(merged.length ? new Map([...[...merged].reverse().flatMap(Object.entries), ...own]) : own);

  function flow() {
    add(1);
    const from = at, { tag, done } = properties(), marked = at > from;
    skip();
    const c = text[at];
    if (c === "*") return alias();
    if (c === '"' || c === "'") return done(quoted());
    if (c !== "[" && c !== "{") return done(marked && !starts(at, true) ? scalar("", tag) : scalar(plain(-1, true), tag));
    const start = at, list = [], map = newMap(), close = c === "[" ? "]" : "}";
    at++;
    for (;;) {
      skip();
      if (at >= text.length || marker()) { at = start; throw wrong(`${c} never closes.`, `${c} no se cierra.`); }
      if (text[at] === close) { at++; return done(c === "[" ? list : finish(map)); }
      if (text[at] === "?" && isEnd(text[at + 1])) throw wrong('keys with "? " are not supported.', 'las claves con "? " no se admiten.');
      const first = at, json = "\"'[{".includes(text[at]), key = text[at] === ":" && !starts(at, true) ? null : flow(), end = at, written = text.slice(first, end), literal = json || /^\*|!!str\s/.test(written), source = json ? key : written.replace(/^(?:[&!]\S*\s+)+/, ""), id = json || !/^\*|\n/.test(source) ? source : String(key);
      skip();
      if (text[at] === ":" && (json || isEnd(text[at + 1]) || ",[]{}".includes(text[at + 1])) && !(c === "[" && text.slice(first, at).includes("\n"))) {
        at++; skip();
        if (key !== null && typeof key === "object" && !JSON.isRawJSON?.(key)) throw wrong("a key cannot be a list or a map.", "una clave no puede ser una lista ni un mapa.");
        const value = ",]}".includes(text[at] ?? "x") ? null : flow();
        if (c === "{") put(map, id, value, literal); else { const one = newMap(); put(one, id, value, literal); list.push(finish(one)); }
        skip();
      } else if (c === "[") list.push(key); else put(map, id, null);
      if (text[at] === ",") at++; else if (at < text.length && text[at] !== close) throw wrong(`a comma or ${close} is missing.`, `falta una coma o ${close}.`);
    }
  }

  // Reads "key:" if there is one here. Otherwise stays in place and returns undefined.
  let literal = false; // How the last key was written.
  function key() {
    const start = at;
    let id, tag, done = (v) => v;
    if (text[at] === "&" || text[at] === "!") ({ tag, done } = properties());
    const exact = tag === "!!str" || "\"'*".includes(text[at] ?? "x");
    if (text[at] === '"' || text[at] === "'") { const from = at; try { id = quoted(); } catch { /* not a key */ } if (text.slice(from, at).includes("\n")) id = undefined; }
    else if (text[at] === "*") { const label = /^\*[^\s,[\]{}]+(?=[ \t]+:(?:\s|$))/.exec(text.slice(at, at + 200)); if (label) id = String(alias()); }
    else if (starts(at)) { const end = plainEnd(at); id = text.slice(at, end); at = end; }
    while (id !== undefined && isSpace(text[at])) at++;
    if (id === undefined || text[at] !== ":" || !isEnd(text[at + 1])) { at = start; return undefined; }
    at++;
    literal = exact;
    return done(id);
  }

  // A value after "key:" or "- ". `parent` is the column of that key or dash.
  function value(parent, afterKey) {
    add(1);
    const line = at;
    next();
    let inline = !text.slice(line, at).includes("\n") && at > 0 && parent >= 0;
    // After a line break, what follows has to be indented more. A list in a map can stay at the same column.
    const inside = () => at < text.length && !marker() && (inline || column() > parent || (afterKey && column() === parent && text[at] === "-" && isEnd(text[at + 1])));
    if (!inside()) return null;
    if (inline && afterKey) {
      if (text[at] === "-" && isEnd(text[at + 1])) throw wrong("a list has to start on its own line.", "una lista tiene que empezar en su propia línea.");
      const from = at, found = "&!".includes(text[at]) ? undefined : key();
      if (found !== undefined) { at = from; throw wrong('there is a second ": " on this line. Put the value in quotes.', 'hay un segundo ": " en esta línea. Pon el valor entre comillas.'); }
    } else {
      const from = at, col = column(), found = key();
      if (found !== undefined) { at = from; return map(col); }
    }
    let { tag, done } = properties();
    while (text[at] === "\n" || text[at] === "#") {
      const mark = at;
      next(); inline = false;
      if (!inside()) { at = mark; return done(scalar("", tag)); }
      const from = at, col = column(), found = key();
      if (found !== undefined) { at = from; return done(map(col)); }
      const again = properties(), before = done;
      tag ??= again.tag; done = (v) => before(again.done(v));
    }
    const c = text[at];
    if (c === "-" && isEnd(text[at + 1])) return done(list(column()));
    if (c === "?" && isEnd(text[at + 1])) throw wrong('keys with "? " are not supported.', 'las claves con "? " no se admiten.');
    let out;
    if (c === "*") out = alias();
    else if (c === "|" || c === ">") return done(block(parent));
    else if (c === '"' || c === "'") { out = quoted(); if (tag && tag !== "!!str") out = resolve(out); }
    else if (c === "[" || c === "{") out = flow();
    else out = scalar(plain(parent, false), tag);
    endLine();
    return done(out);
  }
  // Whether another item starts at this column.
  function more(col) {
    next();
    if (at >= text.length || marker() || column() < col) return false;
    if (column() > col) throw wrong("the indentation does not match the lines above.", "la sangría no coincide con las líneas de arriba.");
    return true;
  }
  function list(col) {
    const out = [];
    do {
      if (text[at] !== "-" || !isEnd(text[at + 1])) break;
      at++; out.push(value(col, false));
    } while (more(col));
    return out;
  }
  function map(col) {
    const out = newMap();
    do {
      if (text[at] === "-" && isEnd(text[at + 1])) throw wrong("a list item cannot be here, among the keys of a map.", "aquí no puede ir un elemento de lista, entre las claves de un mapa.");
      if (text[at] === "?" && isEnd(text[at + 1])) throw wrong('keys with "? " are not supported.', 'las claves con "? " no se admiten.');
      const from = at, id = key();
      if (id === undefined) throw wrong('a key followed by ": " was expected.', 'se esperaba una clave seguida de ": ".');
      const after = at, exact = literal;
      const v = value(col, true), back = at;
      at = from; put(out, id, v, exact); at = Math.max(back, after);
    } while (more(col));
    return finish(out);
  }

  const documents = [];
  for (;;) {
    skip();
    let directive = false;
    while (text[at] === "%" && column() === 0) { directive = true; const end = text.indexOf("\n", at); at = end < 0 ? text.length : end; skip(); }
    const open = marker() && text[at] === "-";
    if (at >= text.length && !open) { if (directive) throw wrong("--- is missing.", "falta ---."); break; }
    if (marker() && !open) { at += 3; endLine(); continue; }
    if (directive && !open) throw wrong("--- is missing.", "falta ---.");
    if (open) at += 3;
    anchors = new Map();
    documents.push(value(-1, false));
    skip();
    if (at < text.length && !marker()) throw wrong("the indentation does not match the lines above.", "la sangría no coincide con las líneas de arriba.");
    if (text[at] === ".") { at += 3; endLine(); }
  }
  return documents;
}
