// Turns the options of a curl command into what it asks for.
import { addFormField, addTextField } from "./curl-form.js";
import { NOTES, noFile, refuseVariables } from "./curl-notes.js";
import { IGNORED } from "./curl-options.js";
import { fail } from "./fail.js";

// What the command asks for. `implied` are the headers that come from other options, not from -H. `variables` are the
// texts that the shell would change, such as $TOKEN.
const newRequest = (variables) => ({
  variables,
  url: undefined,
  method: undefined,
  headers: [],
  implied: new Map(),
  removed: new Set(),
  cookies: [],
  body: null,
  form: [],
  notes: [],
  user: undefined,
  token: undefined,
  isGet: false,
  isHead: false,
  query: [],
  isUntyped: false,
  hasGlobs: true,
  seconds: 0,
});

// curl puts & between the pieces, except before those of --json.
function addData(request, piece, gap = "&") {
  request.body = request.body ? request.body + gap + piece : piece;
}

function addPlainData(request, value) {
  if (value.startsWith("@")) throw noFile();
  addData(request, value);
}

const percent = (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`;

// Text for --data-urlencode or --url-query. The first = separates the name, even after an @. Without any =, what
// follows an @ is a file.
function encodeData(request, value) {
  const [match, name, content = value] = /^([^=]*)=([^]*)$/.exec(value) || [];
  if (match === undefined && value.includes("@")) throw noFile();
  refuseVariables(request, content);
  const encoded = encodeURIComponent(content).replace(/[!'()*]/g, percent);
  return name ? `${name}=${encoded}` : encoded;
}

// What each option does. The ones that are not here nor in IGNORED have no equivalent.
const APPLY = {
  url(request, value) {
    // Browsers also copy it for the old console of Windows, which has ^ before each quote and each line break.
    if (value.startsWith("^")) {
      throw fail(
        'This is for the Windows cmd. In the browser, choose "Copy as cURL (bash)".',
        "Esto es para el cmd de Windows. En el navegador, elige «Copiar como cURL (bash)».",
      );
    }
    if (request.url) throw fail("There is more than one address.", "Hay más de una dirección.");
    request.url = value;
  },
  request(request, value) {
    request.method = value;
  },
  header(request, value) {
    const [match, name, content = ""] = /^([^:;]+)(?::\s*([^]*)|;)$/.exec(value) || [];
    if (!match) {
      throw fail(
        `"${value}" is not a header such as Name: value.`,
        `«${value}» no es una cabecera del tipo Nombre: valor.`,
      );
    }
    // "Name:" removes the header in curl; "Name;" sends it empty.
    if (!content && !match.endsWith(";")) request.removed.add(name.trim().toLowerCase());
    else request.headers.push([name.trim(), content.trim()]);
  },
  data: addPlainData,
  "data-binary": addPlainData,
  "data-ascii": addPlainData,
  "data-raw": (request, value) => addData(request, value),
  json(request, value) {
    if (value.startsWith("@")) throw noFile();
    addData(request, value, "");
    request.implied.set("Content-Type", "application/json").set("Accept", "application/json");
  },
  "data-urlencode": (request, value) => addData(request, encodeData(request, value)),
  "url-query"(request, value) {
    // After a + it is already encoded.
    request.query.push(value.startsWith("+") ? value.slice(1) : encodeData(request, value));
  },
  form: addFormField,
  "form-string": addTextField,
  user(request, value) {
    request.user = value;
  },
  "oauth2-bearer"(request, value) {
    request.token = value;
  },
  cookie(request, value) {
    if (!value.includes("=")) throw noFile();
    request.cookies.push(value);
  },
  "user-agent": (request, value) => request.implied.set("User-Agent", value),
  // ;auto is for the next addresses of a redirection, and it is not sent.
  referer: (request, value) => request.implied.set("Referer", value.replace(/;auto$/, "")),
  globoff(request) {
    request.hasGlobs = false;
  },
  get(request) {
    request.isGet = true;
  },
  head(request) {
    request.isHead = true;
  },
  "max-time"(request, value) {
    request.seconds = Number(value);
    if (!(request.seconds >= 0)) {
      throw fail("--max-time needs a number of seconds.", "--max-time necesita un número de segundos.");
    }
  },
  insecure: (request) => request.notes.push(NOTES.insecure),
  // A single number is where it starts.
  range: (request, value) => request.implied.set("Range", `bytes=${value}${value.includes("-") ? "" : "-"}`),
};

export function readRequest(options, variables) {
  const request = newRequest(variables);
  for (const [name, value] of options) {
    if (Object.hasOwn(APPLY, name)) {
      APPLY[name](request, value);
    } else if (!IGNORED.has(name)) {
      throw fail(`fetch has no equivalent of --${name}.`, `fetch no tiene equivalente de --${name}.`);
    }
  }
  return request;
}
