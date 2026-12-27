// Reads a curl command as a list of options.
import { fail } from "./fail.js";
import { splitCommands } from "./shell-words.js";

// The short options and their long names.
const LETTERS = {
  X: "request",
  H: "header",
  d: "data",
  u: "user",
  b: "cookie",
  A: "user-agent",
  e: "referer",
  F: "form",
  I: "head",
  G: "get",
  L: "location",
  o: "output",
  m: "max-time",
  k: "insecure",
  x: "proxy",
  w: "write-out",
  s: "silent",
  S: "show-error",
  v: "verbose",
  i: "include",
  f: "fail",
  g: "globoff",
  N: "no-buffer",
  O: "remote-name",
  J: "remote-header-name",
  D: "dump-header",
  "#": "progress-bar",
  q: "disable",
  r: "range",
  T: "upload-file",
};

const WITH_VALUE = new Set([
  "request",
  "header",
  "data",
  "data-raw",
  "data-binary",
  "data-ascii",
  "data-urlencode",
  "json",
  "user",
  "cookie",
  "user-agent",
  "referer",
  "form",
  "form-string",
  "url",
  "output",
  "max-time",
  "connect-timeout",
  "proxy",
  "write-out",
  "upload-file",
  "retry",
  "oauth2-bearer",
  "dump-header",
  "range",
  "retry-delay",
  "retry-max-time",
  "trace",
  "trace-ascii",
  "url-query",
]);

// The ones that do not change what curl sends.
export const IGNORED = new Set([
  "location",
  "silent",
  "show-error",
  "verbose",
  "include",
  "fail",
  "globoff",
  "no-buffer",
  "remote-name",
  "remote-header-name",
  "dump-header",
  "disable",
  "compressed",
  "output",
  "write-out",
  "connect-timeout",
  "retry",
  "retry-delay",
  "retry-max-time",
  "retry-all-errors",
  "retry-connrefused",
  "trace",
  "trace-ascii",
  "trace-time",
  "http1.1",
  "http2",
  "no-progress-meter",
  "progress-bar",
  "fail-with-body",
]);

const WITHOUT_VALUE = new Set(["get", "head", "insecure"]);

// The words of the command, and what the shell would change in them, such as $TOKEN or $(date), which stays as it is.
export function readWords(text) {
  const variables = new Set();
  const onVariable = (variable) => {
    variables.add(variable);
    return variable;
  };
  const [words = []] = splitCommands(text.trim().replace(/^\$\s+/, ""), { name: "curl", onVariable });
  return { words, variables: [...variables] };
}

const unknown = (shown) =>
  fail(`This tool does not know the option ${shown}.`, `Esta herramienta no conoce la opción ${shown}.`);

class OptionReader {
  #rest;
  #options = [];

  constructor(words) {
    this.#rest = [...words];
  }

  read() {
    while (this.#rest.length) this.#readWord(this.#rest.shift());
    return this.#options;
  }

  #readWord(word) {
    if (word.startsWith("--")) this.#readName(word);
    else if (word.length > 1 && word.startsWith("-")) this.#readLetters(word);
    else this.#options.push(["url", word]);
  }

  #readName(word) {
    const name = word.slice(2);
    if (WITH_VALUE.has(name)) this.#options.push([name, this.#valueOf(word)]);
    else if (IGNORED.has(name) || WITHOUT_VALUE.has(name)) this.#options.push([name]);
    else throw unknown(word);
  }

  // Several letters can go together, as in -sSL, and the last one can have its value next to it, as in -XPOST.
  #readLetters(word) {
    for (let i = 1; i < word.length; i++) {
      const name = LETTERS[word[i]];
      if (!name) throw unknown(`-${word[i]}`);
      if (WITH_VALUE.has(name)) {
        this.#options.push([name, word.slice(i + 1) || this.#valueOf(`-${word[i]}`)]);
        return;
      }
      this.#options.push([name]);
    }
  }

  #valueOf(shown) {
    if (!this.#rest.length) throw fail(`${shown} needs a value.`, `A ${shown} le falta un valor.`);
    return this.#rest.shift();
  }
}

// The options as a list of [name, value]. An address is the option url.
export const readOptions = (words) => new OptionReader(words).read();
