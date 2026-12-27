// Checks that a text is good XML and turns it into a tree.
import { fail } from "./fail.js";

const NAME = "[\\p{L}_:][\\p{L}\\p{M}\\p{N}_:.·-]*";
const REFERENCE = new RegExp(`&(?:#(\\d+);|#x([\\da-fA-F]+);|(${NAME});)?`, "gu");
const KNOWN = ["amp", "lt", "gt", "quot", "apos"];
const CONTROL = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u;
const LAST_CHARACTER = 0x10ffff;

const VALUE = `"[^"<]*"|'[^'<]*'`;
const QUOTED = `"[^"]*"|'[^']*'`;
const ATTRIBUTE = new RegExp(`([^\\s=]+)\\s*=\\s*(${QUOTED})`, "g");

// Inside a DOCTYPE, a comment or an instruction can have an apostrophe alone.
const NOTE = "<!--(?:(?!-->)[^])*-->|<\\?(?:(?!\\?>)[^])*\\?>";

// <?xml version="1.0" encoding="utf-8" standalone="yes"?>
const VERSION = /\s+version\s*=\s*(?:"1\.\d+"|'1\.\d+')/.source;
const ENCODING = /\s+encoding\s*=\s*(?:"[A-Za-z][\w.-]*"|'[A-Za-z][\w.-]*')/.source;
const STANDALONE = /\s+standalone\s*=\s*(?:"(?:yes|no)"|'(?:yes|no)')/.source;
const DECLARATION = new RegExp(`^<\\?xml${VERSION}(?:${ENCODING})?(?:${STANDALONE})?\\s*\\?>$`);
const DOCTYPE = "<!DOCTYPE";

const TOKEN = new RegExp(
  [
    "<!--(?<comment>[^]*?)-->",
    "<!\\[CDATA\\[[^]*?\\]\\]>",
    "<\\?[^]*?\\?>",
    // A DOCTYPE can have definitions in brackets.
    `${DOCTYPE}(?:[^\\[>"']|${QUOTED})*(?:\\[(?:${NOTE}|(?!<!--|<\\?)[^\\]"']|${QUOTED})*\\]\\s*)?>`,
    `</(?<closed>${NAME})\\s*>`,
    `<(?<opened>${NAME})(?<attributes>(?:\\s+${NAME}\\s*=\\s*(?:${VALUE}))*)\\s*(?<slash>/?)>`,
    "[^<]+",
  ].join("|"),
  "uy",
);

// Whether &#65; or &#x41; is a character that XML allows.
function isCharacter(decimal, hex) {
  if (!decimal && !hex) return false;
  const code = decimal ? Number(decimal) : parseInt(hex, 16);
  return code <= LAST_CHARACTER && !CONTROL.test(String.fromCodePoint(code));
}

class XmlReader {
  #text;
  #linesBefore;
  #names = KNOWN; // The ones that &name; can have, or null if the document defines its own.
  #root = { name: null, children: [] };
  #open = [this.#root]; // The elements that have not closed yet, from the outside in.

  constructor(text, linesBefore) {
    this.#text = text;
    this.#linesBefore = linesBefore;
  }

  read() {
    this.#checkCharacters();
    let at = 0;
    while (at < this.#text.length) {
      TOKEN.lastIndex = at;
      const token = TOKEN.exec(this.#text);
      if (!token) {
        const seen = this.#text.slice(at, at + 30).split("\n")[0];
        throw this.#wrong(at, `this tag is not valid: ${seen}`, `esta etiqueta no es válida: ${seen}`);
      }
      const end = TOKEN.lastIndex;
      this.#add(token[0], token.groups, at, end);
      at = end;
    }
    this.#checkEnd();
    return this.#root;
  }

  // Adds to the tree what goes from `at` to `end`.
  #add(source, { comment, closed, opened, attributes, slash }, at, end) {
    if (closed) return this.#closeTag(closed, at, end);
    if (opened) return this.#openTag({ name: opened, attributes, isEmpty: !!slash }, at, end);
    if (source.startsWith("<?")) this.#checkInstruction(source, at);
    else if (source.startsWith(DOCTYPE)) this.#checkDoctype(at);
    else if (comment !== undefined) this.#checkComment(comment, at);
    else if (source[0] !== "<") this.#checkText(source, at);
    const isText = source[0] !== "<" || source.startsWith("<![");
    this.#open.at(-1).children.push({ source, blank: !source.trim(), text: isText });
  }

  #openTag({ name, attributes, isEmpty }, at, end) {
    this.#checkReferences(attributes, at);
    const pairs = [...attributes.matchAll(ATTRIBUTE)];
    const seen = new Set();
    for (const [, key] of pairs) {
      if (seen.has(key)) {
        throw this.#wrong(
          at,
          `<${name}> has the attribute ${key} twice.`,
          `<${name}> tiene dos veces el atributo ${key}.`,
        );
      }
      seen.add(key);
    }
    const tag = { name, at, end, attributes: pairs.map(([, key, value]) => `${key}=${value}`), children: [] };
    this.#open.at(-1).children.push(tag);
    if (!isEmpty) this.#open.push(tag);
  }

  #closeTag(name, at, end) {
    const node = this.#open.at(-1);
    if (!node.name) throw this.#wrong(at, `</${name}> was never opened.`, `</${name}> no se había abierto.`);
    if (node.name !== name) {
      const line = this.#lineOf(node.at);
      throw this.#wrong(
        at,
        `</${name}> closes <${node.name}>, opened on line ${line}.`,
        `</${name}> cierra <${node.name}>, abierta en la línea ${line}.`,
      );
    }
    node.end = end;
    this.#open.pop();
  }

  #checkCharacters() {
    const at = this.#text.search(CONTROL);
    if (at < 0) return;
    const code = this.#text.charCodeAt(at).toString(16).toUpperCase().padStart(4, "0");
    throw this.#wrong(at, `XML does not allow the character U+${code}.`, `XML no admite el carácter U+${code}.`);
  }

  // The declaration of XML looks like an instruction, but it has its own place.
  #checkInstruction(source, at) {
    if (!/^<\?xml\s/.test(source)) return;
    if (at > 0) {
      throw this.#wrong(at, "<?xml ... ?> can only be at the very start.", "<?xml ... ?> solo puede ir al principio.");
    }
    if (!DECLARATION.test(source)) {
      throw this.#wrong(at, `this declaration is not valid: ${source}`, `esta declaración no es válida: ${source}`);
    }
  }

  #checkDoctype(at) {
    if (this.#open.length > 1 || this.#root.children.some((child) => child.name)) {
      throw this.#wrong(at, "the DOCTYPE goes before the main element.", "el DOCTYPE va antes del elemento principal.");
    }
    // It can define more names for characters, here or in another file.
    this.#names = null;
  }

  #checkComment(comment, at) {
    if (!/--|-$/.test(comment)) return;
    throw this.#wrong(at, "a comment cannot contain --", "un comentario no puede contener --");
  }

  #checkText(source, at) {
    this.#checkReferences(source, at);
    const end = source.indexOf("]]>");
    if (end >= 0) throw this.#wrong(at + end, "write ]]> as ]]&gt;", "escribe ]]> como ]]&gt;");
  }

  #checkReferences(part, start) {
    for (const [written, decimal, hex, name] of part.matchAll(REFERENCE)) {
      const isKnown = name ? !this.#names || this.#names.includes(name) : isCharacter(decimal, hex);
      if (isKnown) continue;
      const at = start + part.indexOf(written);
      if (written === "&") throw this.#wrong(at, "write & as &amp;", "escribe & como &amp;");
      throw this.#wrong(at, `XML does not know ${written}`, `XML no conoce ${written}`);
    }
  }

  #checkEnd() {
    const last = this.#open.at(-1);
    if (last.name) {
      const line = this.#lineOf(last.at);
      throw fail(
        `<${last.name}>, opened on line ${line}, never closes.`,
        `<${last.name}>, abierta en la línea ${line}, no se cierra.`,
      );
    }
    const { children } = this.#root;
    const tags = children.filter((child) => child.name);
    if (tags.length !== 1 || children.some((child) => child.text && !child.blank)) {
      throw fail(
        "XML needs one main element, with nothing outside it.",
        "Un XML necesita un único elemento principal, sin nada fuera.",
      );
    }
  }

  #lineOf(at) {
    return this.#linesBefore + this.#text.slice(0, at).split("\n").length;
  }

  #wrong(at, en, es) {
    const line = this.#lineOf(at);
    return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`);
  }
}

// Returns the document as a tree. An element has `name`, `attributes`, `children` and where it starts and ends in the
// text (`at` and `end`). Any other node has its `source`, and whether it is `text` and `blank`.
export const parseXml = (text, linesBefore) => new XmlReader(text, linesBefore).read();
