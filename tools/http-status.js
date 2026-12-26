import { fail } from "./fail.js";

// The registered codes, without those that are reserved and unused.
const CODES = {
  100: ["Continue", "Send the body: the headers are fine.", "Envía el cuerpo: las cabeceras están bien."],
  101: [
    "Switching Protocols",
    "The server changes protocol as asked, for example to WebSocket.",
    "El servidor cambia de protocolo como se pidió, por ejemplo a WebSocket.",
  ],
  102: ["Processing", "The server is still working. No longer in use.", "El servidor sigue trabajando. Ya no se usa."],
  103: [
    "Early Hints",
    "Resources the browser can start loading before the final answer.",
    "Recursos que el navegador puede ir cargando antes de la respuesta final.",
  ],
  200: ["OK", "The request worked.", "La petición funcionó."],
  201: [
    "Created",
    "Something new was created. Location usually says where.",
    "Se creó algo nuevo. Location suele decir dónde.",
  ],
  202: ["Accepted", "Accepted, but the work is not finished yet.", "Aceptada, pero el trabajo aún no ha terminado."],
  203: [
    "Non-Authoritative Information",
    "It worked, but a proxy changed the answer.",
    "Funcionó, pero un proxy cambió la respuesta.",
  ],
  204: ["No Content", "It worked and there is no body to send.", "Funcionó y no hay cuerpo que enviar."],
  205: ["Reset Content", "It worked: clear the form or view.", "Funcionó: vacía el formulario o la vista."],
  206: ["Partial Content", "Only the part asked for with Range.", "Solo la parte pedida con Range."],
  207: ["Multi-Status", "Several results in one answer (WebDAV).", "Varios resultados en una respuesta (WebDAV)."],
  208: [
    "Already Reported",
    "These items were already listed (WebDAV).",
    "Estos elementos ya se habían listado (WebDAV).",
  ],
  226: [
    "IM Used",
    "The answer holds only the changes asked for. Rare.",
    "La respuesta lleva solo los cambios pedidos. Poco común.",
  ],
  300: ["Multiple Choices", "There are several versions to choose from.", "Hay varias versiones para elegir."],
  301: [
    "Moved Permanently",
    "It moved for good. Browsers and search engines remember it. A POST may become a GET: use 308 to avoid it.",
    "Se movió para siempre. Navegadores y buscadores lo recuerdan. Un POST puede pasar a GET: usa 308 para evitarlo.",
  ],
  302: [
    "Found",
    "It is elsewhere for now. A POST may become a GET: use 307 to avoid it.",
    "Está en otro sitio por ahora. Un POST puede pasar a GET: usa 307 para evitarlo.",
  ],
  303: [
    "See Other",
    "Get the answer from another address with GET, as after sending a form.",
    "Pide la respuesta en otra dirección con GET, como tras enviar un formulario.",
  ],
  304: ["Not Modified", "Your cached copy is still good.", "Tu copia en caché sigue valiendo."],
  305: [
    "Use Proxy",
    "Obsolete. Browsers ignore it for security.",
    "Obsoleto. Los navegadores lo ignoran por seguridad.",
  ],
  307: [
    "Temporary Redirect",
    "It is elsewhere for now. Repeat the request there with the same method and body.",
    "Está en otro sitio por ahora. Repite allí la petición con el mismo método y cuerpo.",
  ],
  308: [
    "Permanent Redirect",
    "It moved for good. Repeat the request there with the same method and body.",
    "Se movió para siempre. Repite allí la petición con el mismo método y cuerpo.",
  ],
  400: [
    "Bad Request",
    "The server cannot understand the request: check its syntax and data.",
    "El servidor no entiende la petición: revisa su sintaxis y sus datos.",
  ],
  401: [
    "Unauthorized",
    "You need to sign in, or the credentials are wrong or expired.",
    "Tienes que iniciar sesión, o las credenciales son incorrectas o han caducado.",
  ],
  402: [
    "Payment Required",
    "Reserved. Some APIs use it for unpaid accounts or used-up quotas.",
    "Reservado. Algunas API lo usan para cuentas sin pagar o cuotas agotadas.",
  ],
  403: [
    "Forbidden",
    "The server understood you but you do not have permission. Signing in again will not help.",
    "El servidor te entendió, pero no tienes permiso. Volver a iniciar sesión no servirá.",
  ],
  404: [
    "Not Found",
    "There is nothing at this address, or the server does not want to say so.",
    "No hay nada en esta dirección, o el servidor no quiere decirlo.",
  ],
  405: [
    "Method Not Allowed",
    "The address exists but not for this method. Allow lists the valid ones.",
    "La dirección existe, pero no con este método. Allow indica los válidos.",
  ],
  406: [
    "Not Acceptable",
    "There is no version in the format or language asked for.",
    "No hay una versión en el formato o idioma pedidos.",
  ],
  407: ["Proxy Authentication Required", "The proxy asks you to sign in.", "El proxy te pide que te identifiques."],
  408: ["Request Timeout", "The request took too long to arrive.", "La petición tardó demasiado en llegar."],
  409: [
    "Conflict",
    "It clashes with the current state, for example a duplicate or an old version.",
    "Choca con el estado actual, por ejemplo un duplicado o una versión antigua.",
  ],
  410: ["Gone", "It was here and was removed for good.", "Estuvo aquí y se eliminó para siempre."],
  411: ["Length Required", "Content-Length is missing.", "Falta Content-Length."],
  412: [
    "Precondition Failed",
    "A condition such as If-Match was not met: someone may have changed it.",
    "No se cumplió una condición como If-Match: quizá alguien lo ha cambiado.",
  ],
  413: [
    "Content Too Large",
    "The body is larger than the server accepts.",
    "El cuerpo es más grande de lo que acepta el servidor.",
  ],
  414: [
    "URI Too Long",
    "The address is too long. Send the data in the body.",
    "La dirección es demasiado larga. Envía los datos en el cuerpo.",
  ],
  415: [
    "Unsupported Media Type",
    "The server does not accept this format: check Content-Type.",
    "El servidor no acepta este formato: revisa Content-Type.",
  ],
  416: [
    "Range Not Satisfiable",
    "The part asked for with Range does not exist.",
    "La parte pedida con Range no existe.",
  ],
  417: [
    "Expectation Failed",
    "The server cannot do what Expect asks.",
    "El servidor no puede cumplir lo que pide Expect.",
  ],
  418: ["I'm a Teapot", "A joke from 1998. It is not a real error.", "Una broma de 1998. No es un error de verdad."],
  421: [
    "Misdirected Request",
    "The request reached a server that does not serve this site.",
    "La petición llegó a un servidor que no sirve este sitio.",
  ],
  422: [
    "Unprocessable Content",
    "The format is right but the data is not valid.",
    "El formato es correcto, pero los datos no son válidos.",
  ],
  423: ["Locked", "The resource is locked (WebDAV).", "El recurso está bloqueado (WebDAV)."],
  424: [
    "Failed Dependency",
    "It failed because an earlier request failed (WebDAV).",
    "Falló porque falló una petición anterior (WebDAV).",
  ],
  425: [
    "Too Early",
    "The server will not risk a request that could be repeated by an attacker. Try again.",
    "El servidor no se arriesga con una petición que un atacante podría repetir. Inténtalo otra vez.",
  ],
  426: [
    "Upgrade Required",
    "You must use another protocol, given in Upgrade.",
    "Tienes que usar otro protocolo, indicado en Upgrade.",
  ],
  428: [
    "Precondition Required",
    "Send a condition such as If-Match, to avoid overwriting changes.",
    "Envía una condición como If-Match, para no pisar cambios.",
  ],
  429: [
    "Too Many Requests",
    "You are going too fast. Retry-After may say how long to wait.",
    "Vas demasiado rápido. Retry-After puede decir cuánto esperar.",
  ],
  431: [
    "Request Header Fields Too Large",
    "The headers are too large. Often there are too many cookies.",
    "Las cabeceras son demasiado grandes. A menudo sobran cookies.",
  ],
  451: ["Unavailable For Legal Reasons", "Blocked for a legal reason.", "Bloqueado por un motivo legal."],
  500: [
    "Internal Server Error",
    "Something broke on the server: look at its logs.",
    "Algo falló en el servidor: mira sus registros.",
  ],
  501: ["Not Implemented", "The server does not know this method.", "El servidor no conoce este método."],
  502: [
    "Bad Gateway",
    "The proxy got an invalid answer from the server behind it. It may be down.",
    "El proxy recibió una respuesta no válida del servidor que tiene detrás. Puede estar caído.",
  ],
  503: [
    "Service Unavailable",
    "Overloaded or under maintenance. Retry-After may say when to come back.",
    "Saturado o en mantenimiento. Retry-After puede decir cuándo volver.",
  ],
  504: [
    "Gateway Timeout",
    "The server behind the proxy took too long to answer.",
    "El servidor que hay detrás del proxy tardó demasiado en responder.",
  ],
  505: [
    "HTTP Version Not Supported",
    "The server does not support this version of HTTP.",
    "El servidor no admite esta versión de HTTP.",
  ],
  506: [
    "Variant Also Negotiates",
    "A configuration error when choosing a version of the content.",
    "Un error de configuración al elegir la versión del contenido.",
  ],
  507: [
    "Insufficient Storage",
    "The server has no space left (WebDAV).",
    "El servidor se ha quedado sin espacio (WebDAV).",
  ],
  508: ["Loop Detected", "The request goes round in circles (WebDAV).", "La petición da vueltas sin fin (WebDAV)."],
  510: ["Not Extended", "The request needs an extension. Obsolete.", "La petición necesita una extensión. Obsoleto."],
  511: [
    "Network Authentication Required",
    "Sign in to the network first, as in a hotel or airport.",
    "Identifícate antes en la red, como en un hotel o un aeropuerto.",
  ],
};

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default {
  name: { en: "HTTP status codes", es: "Códigos de estado HTTP" },
  about: {
    en: "What a code such as 404 or 502 means, and what to check",
    es: "Qué significa un código como 404 o 502 y qué revisar",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Code, group (4xx) or words", es: "Código, grupo (4xx) o palabras" },
      example: "404",
    },
  ],

  run({ text }, lang) {
    const query = plain(text.trim());
    // A whole line such as "HTTP/1.1 502 Bad Gateway" also has a code.
    const start = (query.match(/^([1-5]\d{0,2})x{0,2}$/) ?? query.match(/(?<![\d.])([1-5]\d\d)(?![\d.])/))?.[1];
    const words = query.split(/\s+/);
    const found = Object.entries(CODES).filter(([code, texts]) =>
      start ? code.startsWith(start) : words.every((w) => plain(texts.join(" ")).includes(w)),
    );
    if (!found.length || !query) {
      throw fail(
        "No standard code matches. Some services invent their own, such as 499 in nginx or 520 to 526 in Cloudflare.",
        "Ningún código estándar coincide. Algunos servicios inventan los suyos, como 499 en nginx o de 520 a " +
          "526 en Cloudflare.",
      );
    }
    return found.map(([code, [name, en, es]]) => ({
      label: { en: `${code} ${name}`, es: `${code} ${name}` },
      value: { en, es }[lang],
    }));
  },
};
