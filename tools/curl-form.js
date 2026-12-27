// Reads the fields of a form in a curl command: -F and --form-string.
import { NOTES, noFile } from "./curl-notes.js";
import { fail } from "./fail.js";

// The type that curl gives to a file from the end of its name. The others go as bytes.
const TYPES_OF_FILES = [
  [/\.gif$/i, "image/gif"],
  [/\.jpe?g$/i, "image/jpeg"],
  [/\.png$/i, "image/png"],
  [/\.svg$/i, "image/svg+xml"],
  [/\.txt$/i, "text/plain"],
  [/\.html?$/i, "text/html"],
  [/\.pdf$/i, "application/pdf"],
  [/\.xml$/i, "application/xml"],
];

const typeOfFile = (name = "") => TYPES_OF_FILES.find(([end]) => end.test(name))?.[1];

// Reads value;type=...;filename=... from -F. Quotes keep a ; inside the value.
class FieldReader {
  #text;
  #at = 0;

  constructor(text) {
    this.#text = text;
  }

  read() {
    const field = { value: this.#next() };
    while (this.#at < this.#text.length) this.#readPart(field);
    return field;
  }

  #readPart(field) {
    const [start, name] = /^\s*(type|filename|headers|encoder)=/i.exec(this.#text.slice(this.#at)) || [];
    if (start) {
      this.#at += start.length;
      field[name.toLowerCase()] = this.#next();
      return;
    }
    // What follows a type, such as charset=utf-8, belongs to it. curl drops anything else.
    const more = this.#untilSemicolon();
    if (field.type) field.type += `;${more}`;
  }

  #next() {
    const quoted = /\s*"((?:\\[^]|[^"\\])*)"[^;]*/y;
    quoted.lastIndex = this.#at;
    const match = quoted.exec(this.#text);
    // Outside quotes, curl leaves out the spaces around a value.
    if (!match) return this.#untilSemicolon().trim();
    this.#at = quoted.lastIndex + 1;
    return match[1].replace(/\\(["\\])/g, "$1");
  }

  #untilSemicolon() {
    const semicolon = this.#text.indexOf(";", this.#at);
    const end = semicolon < 0 ? this.#text.length : semicolon;
    const text = this.#text.slice(this.#at, end);
    this.#at = end + 1;
    return text;
  }
}

function readField(text) {
  if (/^[@<]/.test(text)) throw noFile();
  if (text.startsWith("(")) {
    throw fail(
      "In -F, a ( at the start opens a group of parts, and fetch has none. For a text, use --form-string.",
      "En -F, un ( al principio abre un grupo de partes, y fetch no tiene. Para un texto, usa --form-string.",
    );
  }
  const field = new FieldReader(text).read();
  if (field.headers !== undefined || field.encoder !== undefined) {
    throw fail(
      "fetch cannot add headers or an encoder to a form field.",
      "fetch no puede añadir cabeceras ni un codificador a un campo de formulario.",
    );
  }
  field.type ||= typeOfFile(field.filename);
  return field;
}

function splitName(text) {
  const equals = text.indexOf("=");
  if (equals < 1) {
    throw fail(`"${text}" is not a form field such as name=value.`, `«${text}» no es un campo del tipo nombre=valor.`);
  }
  return [text.slice(0, equals), text.slice(equals + 1)];
}

function addTextNote(request, name, value) {
  if (/\n/.test(value.replaceAll("\r\n", ""))) request.notes.push(NOTES.lines(name));
}

// For --form-string, where the value has no parts.
export function addTextField(request, text) {
  const [name, value] = splitName(text);
  addTextNote(request, name, value);
  request.form.push([name, { value }]);
}

export function addFormField(request, text) {
  const [name, value] = splitName(text);
  const field = readField(value);
  if (field.filename === undefined) {
    if (field.type) request.notes.push(NOTES.blob(name));
    else addTextNote(request, name, field.value);
  }
  request.form.push([name, field]);
}
