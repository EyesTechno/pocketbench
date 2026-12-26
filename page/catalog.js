// What the page knows about each tool before it loads: its texts, the fields that take a text or a file, and where its
// code is. Written by `npm run catalog` from the files in tools/. Do not edit it.
export default {
  addresses: {
    name: { en: "Test addresses", es: "Direcciones de prueba" },
    about: {
      en: "Postal addresses in real towns of any country, written as people do there, in streets that do not exist",
      es: "Direcciones postales en ciudades reales de cualquier país, escritas como allí, en calles que no existen",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/addresses.js"),
  },
  base64: {
    name: { en: "Base64", es: "Base64" },
    about: { en: "Encode text as Base64, or decode it", es: "Codifica texto en Base64 o descodifícalo" },
    category: "encode",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/base64.js"),
  },
  basicAuth: {
    name: { en: "Basic auth header", es: "Cabecera Basic auth" },
    about: {
      en: "Write the Authorization header for a user and password, or read one",
      es: "Escribe la cabecera Authorization de un usuario y su contraseña, o lee una",
    },
    category: "web",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/basic-auth.js"),
  },
  bcrypt: {
    name: { en: "Bcrypt hash", es: "Hash bcrypt" },
    about: {
      en: "Create the bcrypt hash of a password, also for .htpasswd, or check one",
      es: "Crea el hash bcrypt de una contraseña, también para .htpasswd, o comprueba uno",
    },
    category: "security",
    takes: [
      { id: "password", type: "text" },
      { id: "hash", type: "text" },
    ],
    load: () => import("../tools/bcrypt.js"),
  },
  bezier: {
    name: { en: "Easing curve", es: "Curva de animación" },
    about: { en: "See a CSS cubic-bezier() and how it moves", es: "Mira un cubic-bezier() de CSS y cómo se mueve" },
    category: "css",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/bezier.js"),
  },
  byteUnits: {
    name: { en: "Byte sizes", es: "Tamaños en bytes" },
    about: {
      en: "Convert between bytes, kB, MB, GB and KiB, MiB, GiB, and into bits",
      es: "Convierte entre bytes, kB, MB, GB y KiB, MiB, GiB, y a bits",
    },
    category: "numbers",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/byte-units.js"),
  },
  cacheControl: {
    name: { en: "Cache-Control explained", es: "Entender Cache-Control" },
    about: {
      en: "What a Cache-Control header does in browsers and CDNs, and its mistakes",
      es: "Qué hace una cabecera Cache-Control en navegadores y CDN, y sus errores",
    },
    category: "web",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/cache-control.js"),
  },
  cases: {
    name: { en: "Case converter", es: "Convertir mayúsculas y minúsculas" },
    about: {
      en: "Write a text in uppercase or lowercase, or a name in camelCase, snake_case and others",
      es: "Pasa un texto a mayúsculas o minúsculas, o un nombre a camelCase, snake_case y otros",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/cases.js"),
  },
  certificate: {
    name: { en: "Certificate reader", es: "Leer certificados" },
    about: {
      en: "Names, dates, key and fingerprints of PEM certificates and requests (CSR)",
      es: "Nombres, fechas, clave y huellas de certificados PEM y solicitudes (CSR)",
    },
    category: "security",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/certificate.js"),
  },
  checksum: {
    name: { en: "MD5 and CRC-32", es: "MD5 y CRC-32" },
    about: {
      en: "Checksums of a text, to compare files and cache keys",
      es: "Sumas de comprobación de un texto, para comparar archivos y claves de caché",
    },
    category: "security",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/checksum.js"),
  },
  chmod: {
    name: { en: "chmod permissions", es: "Permisos chmod" },
    about: {
      en: "Translate Unix file permissions between 755, rwxr-xr-x and words",
      es: "Traduce permisos de archivos Unix entre 755, rwxr-xr-x y palabras",
    },
    category: "security",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/chmod.js"),
  },
  cidr: {
    name: { en: "IPv4 networks (CIDR)", es: "Redes IPv4 (CIDR)" },
    about: {
      en: "Mask, range and size of an IPv4 network, and how to split it",
      es: "Máscara, rango y tamaño de una red IPv4, y cómo dividirla",
    },
    category: "web",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/cidr.js"),
  },
  clamp: {
    name: { en: "Fluid clamp()", es: "Tamaño fluido con clamp()" },
    about: {
      en: "Make a CSS size that grows with the screen between two limits",
      es: "Crea un tamaño CSS que crece con la pantalla entre dos límites",
    },
    category: "css",
    takes: [],
    load: () => import("../tools/clamp.js"),
  },
  color: {
    name: { en: "Color converter", es: "Conversor de colores" },
    about: {
      en: "Convert a color between hex, RGB, HSL and OKLCH",
      es: "Convierte un color entre hexadecimal, RGB, HSL y OKLCH",
    },
    category: "css",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/color.js"),
  },
  contrast: {
    name: { en: "Contrast checker", es: "Comprobar el contraste" },
    about: {
      en: "Check that text can be read on its background, with the WCAG levels",
      es: "Comprueba que un texto se lee sobre su fondo, con los niveles de WCAG",
    },
    category: "css",
    takes: [
      { id: "text", type: "text" },
      { id: "back", type: "text" },
    ],
    load: () => import("../tools/contrast.js"),
  },
  cookies: {
    name: { en: "Cookie reader", es: "Leer cookies" },
    about: {
      en: "Explain Set-Cookie headers and find mistakes, or list a Cookie header",
      es: "Explica cabeceras Set-Cookie y encuentra errores, o lista una cabecera Cookie",
    },
    category: "web",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/cookies.js"),
  },
  cors: {
    name: { en: "CORS checker", es: "Comprobar CORS" },
    about: {
      en: "Find out why a browser blocks a request to another site, and what to fix",
      es: "Averigua por qué un navegador bloquea una petición a otro sitio y qué arreglar",
    },
    category: "web",
    takes: [
      { id: "origin", type: "text" },
      { id: "request", type: "textarea" },
      { id: "response", type: "textarea" },
    ],
    load: () => import("../tools/cors.js"),
  },
  count: {
    name: { en: "Text counter", es: "Contar texto" },
    about: { en: "Count characters, words, lines and bytes", es: "Cuenta caracteres, palabras, líneas y bytes" },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/count.js"),
  },
  cron: {
    name: { en: "Cron expression", es: "Expresión cron" },
    about: {
      en: "Explain a cron schedule and see its next runs",
      es: "Explica un horario de cron y mira sus próximas ejecuciones",
    },
    category: "time",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/cron.js"),
  },
  crop: {
    name: { en: "Crop and rotate an image", es: "Recortar y girar una imagen" },
    about: {
      en: "Keep a part of a photo or a screenshot, with fixed proportions or exact pixels, and turn or flip it",
      es: "Quédate con parte de una foto o una captura, con proporciones fijas o píxeles exactos, y gírala o voltéala",
    },
    category: "images",
    takes: [{ id: "file", type: "file", accept: "image/*" }],
    load: () => import("../tools/crop.js"),
  },
  csp: {
    name: { en: "Content Security Policy explained", es: "Entender una Content Security Policy" },
    about: {
      en: "What each part of a CSP allows, and its weak points",
      es: "Qué permite cada parte de una CSP y sus puntos débiles",
    },
    category: "security",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/csp.js"),
  },
  css: {
    name: { en: "CSS formatter", es: "Formatear CSS" },
    about: {
      en: "Put CSS in order, with a line for each thing, or minify it, without changing what it does",
      es: "Ordena CSS, con una línea para cada cosa, o minifícalo, sin cambiar lo que hace",
    },
    category: "css",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/css.js"),
  },
  csv: {
    name: { en: "CSV and JSON", es: "CSV y JSON" },
    about: { en: "Convert CSV to JSON, or JSON to CSV", es: "Convierte CSV en JSON, o JSON en CSV" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/csv.js"),
  },
  curl: {
    name: { en: "curl to fetch", es: "curl a fetch" },
    about: {
      en: "Turn a curl command into JavaScript code with fetch",
      es: "Convierte una orden de curl en código JavaScript con fetch",
    },
    category: "web",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/curl.js"),
  },
  dataUrl: {
    name: { en: "Base64 to image or file", es: "Base64 a imagen o archivo" },
    about: {
      en: "See and download what is inside a Base64 text or a data: address, with its type and size",
      es: "Mira y descarga lo que hay dentro de un texto en Base64 o una dirección data:, con su tipo y tamaño",
    },
    category: "images",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/data-url.js"),
  },
  dates: {
    name: { en: "Days between dates", es: "Días entre fechas" },
    about: {
      en: "Count the days, weeks, months and weekdays between two dates",
      es: "Cuenta los días, semanas, meses y días laborables entre dos fechas",
    },
    category: "time",
    takes: [
      { id: "from", type: "date" },
      { id: "to", type: "date" },
    ],
    load: () => import("../tools/dates.js"),
  },
  diff: {
    name: { en: "Text diff", es: "Comparar textos" },
    about: {
      en: "Compare two texts line by line and get a patch",
      es: "Compara dos textos línea a línea y obtén un parche",
    },
    category: "text",
    takes: [
      { id: "before", type: "textarea" },
      { id: "after", type: "textarea" },
    ],
    load: () => import("../tools/diff.js"),
  },
  dockerRun: {
    name: { en: "docker run to Compose", es: "docker run a Compose" },
    about: {
      en: "Turn docker run commands into a compose.yaml file",
      es: "Convierte órdenes docker run en un archivo compose.yaml",
    },
    category: "web",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/docker-run.js"),
  },
  documents: {
    name: { en: "Compare documents", es: "Comparar documentos" },
    about: {
      en: "See what changed between two Word, Excel, PowerPoint, OpenDocument, PDF or SQLite files, without an upload",
      es: "Mira qué cambió entre dos archivos de Word, Excel, PowerPoint, OpenDocument, PDF o SQLite, sin subirlos",
    },
    category: "images",
    takes: [],
    load: () => import("../tools/documents.js"),
  },
  duration: {
    name: { en: "ISO 8601 duration", es: "Duración ISO 8601" },
    about: {
      en: "Read a duration such as PT1H30M, or write one from 90m or 5400 seconds",
      es: "Entiende una duración como PT1H30M, o escríbela a partir de 90m o 5400 segundos",
    },
    category: "time",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/duration.js"),
  },
  emails: {
    name: { en: "Test emails and usernames", es: "Correos y usuarios de prueba" },
    about: {
      en: "Email addresses at domains reserved for examples, so that nobody gets your tests. All different",
      es: "Direcciones en dominios reservados para ejemplos, para que nadie reciba tus pruebas. Todas distintas",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/emails.js"),
  },
  entities: {
    name: { en: "HTML entities", es: "Entidades HTML" },
    about: {
      en: "Escape text for HTML, or turn &amp; and the like back into text",
      es: "Escapa texto para HTML, o convierte &amp; y similares en texto",
    },
    category: "encode",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/entities.js"),
  },
  env: {
    name: { en: ".env and JSON", es: ".env y JSON" },
    about: {
      en: "Turn a .env file into JSON, or JSON into a .env file",
      es: "Pasa un archivo .env a JSON, o un JSON a .env",
    },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/env.js"),
  },
  escapes: {
    name: { en: "String escaper", es: "Escapar cadenas" },
    about: {
      en: "Quote text for JSON, JavaScript, a shell or a regular expression, and back",
      es: "Entrecomilla texto para JSON, JavaScript, la consola o una expresión regular, y al revés",
    },
    category: "encode",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/escapes.js"),
  },
  favicon: {
    name: { en: "Favicon generator", es: "Generador de favicon" },
    about: {
      en: "Turn an image into the icons of a website: favicon.ico, PNG, manifest and HTML",
      es: "Convierte una imagen en los iconos de una web: favicon.ico, PNG, manifest y HTML",
    },
    category: "images",
    takes: [{ id: "file", type: "file", accept: "image/*" }],
    load: () => import("../tools/favicon.js"),
  },
  fileHash: {
    name: { en: "File hash", es: "Hash de un archivo" },
    about: {
      en: "SHA-256, SHA-512, MD5 and other checksums of a file, to check a download",
      es: "SHA-256, SHA-512, MD5 y otras sumas de comprobación de un archivo, para comprobar una descarga",
    },
    category: "security",
    takes: [{ id: "file", type: "file" }],
    load: () => import("../tools/file-hash.js"),
  },
  gitignore: {
    name: { en: "gitignore tester", es: "Probar un .gitignore" },
    about: {
      en: "See which files a .gitignore leaves out, and which rule does it",
      es: "Mira qué archivos excluye un .gitignore y qué regla lo hace",
    },
    category: "text",
    takes: [
      { id: "rules", type: "textarea" },
      { id: "paths", type: "textarea" },
    ],
    load: () => import("../tools/gitignore.js"),
  },
  gzip: {
    name: { en: "Gzip and deflate", es: "Gzip y deflate" },
    about: {
      en: "Compress a text or a file and see how small it gets, or open what is compressed",
      es: "Comprime un texto o un archivo y mira cuánto ocupa, o abre lo que está comprimido",
    },
    category: "encode",
    takes: [
      { id: "text", type: "textarea" },
      { id: "file", type: "file" },
    ],
    load: () => import("../tools/gzip.js"),
  },
  hash: {
    name: { en: "SHA hashes", es: "Hashes SHA" },
    about: {
      en: "SHA-256, SHA-384, SHA-512 and SHA-1 of a text, also as an integrity attribute",
      es: "SHA-256, SHA-384, SHA-512 y SHA-1 de un texto, también como atributo integrity",
    },
    category: "security",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/hash.js"),
  },
  hex: {
    name: { en: "Hex and bytes", es: "Hexadecimal y bytes" },
    about: {
      en: "Turn text into hexadecimal bytes, or bytes into text",
      es: "Pasa texto a bytes en hexadecimal, o bytes a texto",
    },
    category: "encode",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/hex.js"),
  },
  hmac: {
    name: { en: "HMAC signature", es: "Firma HMAC" },
    about: {
      en: "Sign a message with a key, or check the signature of a webhook",
      es: "Firma un mensaje con una clave o comprueba la firma de un webhook",
    },
    category: "security",
    takes: [
      { id: "text", type: "textarea" },
      { id: "key", type: "text" },
    ],
    load: () => import("../tools/hmac.js"),
  },
  htmlToMarkdown: {
    name: { en: "HTML to Markdown", es: "HTML a Markdown" },
    about: {
      en: "Paste the code of a page, or a part of it copied from the browser, and get it in Markdown",
      es: "Pega el código de una página, o una parte copiada del navegador, y tenla en Markdown",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/html-to-markdown.js"),
  },
  httpStatus: {
    name: { en: "HTTP status codes", es: "Códigos de estado HTTP" },
    about: {
      en: "What a code such as 404 or 502 means, and what to check",
      es: "Qué significa un código como 404 o 502 y qué revisar",
    },
    category: "web",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/http-status.js"),
  },
  iban: {
    name: { en: "Test IBAN generator", es: "Generar IBAN de prueba" },
    about: {
      en: "Accounts of 89 countries with the right check digits, at a bank with a made-up code, only to test software",
      es: "Cuentas de 89 países con los dígitos de control correctos, de un banco con un código inventado, solo para probar programas",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/iban.js"),
  },
  idDate: {
    name: { en: "Date inside an ID", es: "Fecha dentro de un ID" },
    about: {
      en: "When a ULID, MongoDB ObjectId, KSUID or Discord and X ID was created",
      es: "Cuándo se creó un ULID, un ObjectId de MongoDB, un KSUID o un ID de Discord y X",
    },
    category: "time",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/id-date.js"),
  },
  imageBase64: {
    name: { en: "Image to Base64", es: "Imagen a Base64" },
    about: {
      en: "Turn an image, a font or any other file into Base64, ready for CSS or HTML",
      es: "Convierte una imagen, una fuente u otro archivo en Base64, listo para CSS o HTML",
    },
    category: "images",
    takes: [{ id: "file", type: "file" }],
    load: () => import("../tools/image-base64.js"),
  },
  imageColors: {
    name: { en: "Colors of an image", es: "Colores de una imagen" },
    about: {
      en: "Pick the exact color of a point and get the palette of a photo, logo or screenshot",
      es: "Saca el color exacto de un punto y la paleta de una foto, un logo o una captura",
    },
    category: "images",
    takes: [{ id: "file", type: "file", accept: "image/*" }],
    load: () => import("../tools/image-colors.js"),
  },
  imageConvert: {
    name: { en: "Convert, resize and compress images", es: "Convertir, redimensionar y comprimir imágenes" },
    about: {
      en: "PNG, JPEG, WebP and SVG, one or many at once, without the location or other hidden data",
      es: "PNG, JPEG, WebP y SVG, una o muchas a la vez, sin la ubicación ni otros datos ocultos",
    },
    category: "images",
    takes: [{ id: "files", type: "file", accept: "image/*", multiple: true }],
    load: () => import("../tools/image-convert.js"),
  },
  imagesPdf: {
    name: { en: "Images to PDF", es: "Imágenes a PDF" },
    about: {
      en: "Put photos, scans or screenshots in one PDF, a page for each, without losing quality",
      es: "Junta fotos, escaneos o capturas en un PDF, una por página, sin perder calidad",
    },
    category: "images",
    takes: [{ id: "files", type: "file", accept: "image/*", multiple: true }],
    load: () => import("../tools/images-pdf.js"),
  },
  ipRanges: {
    name: { en: "Merge IP ranges", es: "Unir rangos de IP" },
    about: {
      en: "Turn addresses, ranges and networks into the shortest CIDR list, for a firewall",
      es: "Pasa direcciones, rangos y redes a la lista CIDR más corta, para un cortafuegos",
    },
    category: "web",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/ip-ranges.js"),
  },
  ipv6: {
    name: { en: "IPv6 addresses and networks", es: "Direcciones y redes IPv6" },
    about: {
      en: "Shorten or expand an IPv6 address, and see the range of its network",
      es: "Acorta o expande una dirección IPv6 y mira el rango de su red",
    },
    category: "web",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/ipv6.js"),
  },
  json: {
    name: { en: "JSON formatter", es: "Formatear JSON" },
    about: { en: "Check JSON and make it readable or compact", es: "Comprueba un JSON y hazlo legible o compacto" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/json.js"),
  },
  jsonDiff: {
    name: { en: "JSON diff", es: "Comparar JSON" },
    about: {
      en: "See what changed between two JSON documents, ignoring the order of keys",
      es: "Mira qué cambia entre dos JSON, sin importar el orden de las claves",
    },
    category: "data",
    takes: [
      { id: "before", type: "textarea" },
      { id: "after", type: "textarea" },
    ],
    load: () => import("../tools/json-diff.js"),
  },
  jsonLines: {
    name: { en: "JSON Lines", es: "JSON Lines" },
    about: {
      en: "Join JSON Lines (NDJSON) logs into one list, or split a list into lines",
      es: "Une registros JSON Lines (NDJSON) en una lista, o separa una lista en líneas",
    },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/json-lines.js"),
  },
  jsonPath: {
    name: { en: "JSON path", es: "Ruta en un JSON" },
    about: {
      en: "Take values out of a JSON document with JSONPath or JSON Pointer",
      es: "Saca valores de un JSON con JSONPath o JSON Pointer",
    },
    category: "data",
    takes: [
      { id: "text", type: "textarea" },
      { id: "path", type: "text" },
    ],
    load: () => import("../tools/json-path.js"),
  },
  jsonSchema: {
    name: { en: "JSON Schema maker", es: "Crear un JSON Schema" },
    about: { en: "Write a JSON Schema from an example document", es: "Escribe un JSON Schema a partir de un ejemplo" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/json-schema.js"),
  },
  jsonTypes: {
    name: { en: "JSON to TypeScript", es: "JSON a TypeScript" },
    about: { en: "Write the TypeScript types of a JSON document", es: "Escribe los tipos de TypeScript de un JSON" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/json-types.js"),
  },
  jwk: {
    name: { en: "Convert keys: PEM and JWK", es: "Convertir claves: PEM y JWK" },
    about: {
      en: "Turn a PEM key into JWK, or a JWK into PEM, with its thumbprint",
      es: "Pasa una clave PEM a JWK, o un JWK a PEM, con su huella",
    },
    category: "security",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/jwk.js"),
  },
  jwt: {
    name: { en: "JWT decoder", es: "Descodificar JWT" },
    about: {
      en: "Read the header, claims and dates of a JSON Web Token, and check its signature",
      es: "Lee la cabecera, los datos y las fechas de un JSON Web Token, y comprueba su firma",
    },
    category: "security",
    takes: [
      { id: "text", type: "textarea" },
      { id: "key", type: "textarea" },
    ],
    load: () => import("../tools/jwt.js"),
  },
  keyPair: {
    name: { en: "Key pair generator", es: "Generar par de claves" },
    about: {
      en: "Create a public and a private key for SSH, or in PEM to sign tokens",
      es: "Crea una clave pública y una privada para SSH, o en PEM para firmar tokens",
    },
    category: "security",
    again: true,
    takes: [],
    load: () => import("../tools/key-pair.js"),
  },
  lines: {
    name: { en: "Line tools", es: "Ordenar líneas" },
    about: {
      en: "Sort lines, remove or count repeated ones and clean up spaces",
      es: "Ordena líneas, quita o cuenta las repetidas y limpia espacios",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/lines.js"),
  },
  list: {
    name: { en: "Lines to list", es: "Líneas a lista" },
    about: {
      en: "Join lines into a JSON list, an SQL IN, shell arguments and more",
      es: "Une líneas en una lista JSON, un IN de SQL, argumentos de consola y más",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/list.js"),
  },
  looseJson: {
    name: { en: "Fix JSON", es: "Arreglar JSON" },
    about: {
      en: "Turn JSON5, JavaScript objects or Python dictionaries into strict JSON",
      es: "Convierte JSON5, objetos de JavaScript o diccionarios de Python en JSON estricto",
    },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/loose-json.js"),
  },
  lorem: {
    name: { en: "Lorem ipsum", es: "Lorem ipsum" },
    about: {
      en: "Filler text for a design, by paragraphs, sentences or words",
      es: "Texto de relleno para un diseño, por párrafos, frases o palabras",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/lorem.js"),
  },
  markdown: {
    name: { en: "Markdown preview", es: "Vista previa de Markdown" },
    about: {
      en: "See how a README or a note looks, and turn it into HTML",
      es: "Mira cómo queda un README o una nota y conviértelo en HTML",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/markdown.js"),
  },
  markdownTable: {
    name: { en: "Markdown table", es: "Tabla de Markdown" },
    about: {
      en: "Turn CSV or cells copied from a spreadsheet into a Markdown table",
      es: "Convierte un CSV o celdas copiadas de una hoja de cálculo en una tabla de Markdown",
    },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/markdown-table.js"),
  },
  names: {
    name: { en: "Name generator", es: "Generar nombres" },
    about: {
      en: "Made-up names of people, with surnames, in English or Spanish",
      es: "Nombres de personas inventadas, con apellidos, en español o inglés",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/names.js"),
  },
  numberBases: {
    name: { en: "Number bases", es: "Bases numéricas" },
    about: {
      en: "Convert whole numbers of any size between decimal, hexadecimal, binary and octal",
      es: "Convierte números enteros de cualquier tamaño entre decimal, hexadecimal, binario y octal",
    },
    category: "numbers",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/number-bases.js"),
  },
  passphrase: {
    name: { en: "Passphrase generator", es: "Generar frases de contraseña" },
    about: {
      en: "Passwords made of random words, easy to remember and to type",
      es: "Contraseñas de palabras al azar, fáciles de recordar y de escribir",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/passphrase.js"),
  },
  password: {
    name: { en: "Password generator", es: "Generar contraseñas" },
    about: {
      en: "Create strong random passwords and see their strength",
      es: "Crea contraseñas aleatorias y seguras, y mira su fortaleza",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/password.js"),
  },
  pdfPages: {
    name: { en: "Merge, split and turn PDF", es: "Unir, dividir y girar PDF" },
    about: {
      en: "Put several PDF files in one, take out, reorder or turn their pages, or split them, without an upload",
      es: "Junta varios PDF en uno, saca, reordena o gira sus páginas, o divídelos, sin subirlos a ningún sitio",
    },
    category: "images",
    takes: [{ id: "files", type: "file", accept: "application/pdf,.pdf", multiple: true }],
    load: () => import("../tools/pdf-pages.js"),
  },
  people: {
    name: { en: "Test people", es: "Personas de prueba" },
    about: {
      en: "Whole made-up people, with a name, email, date of birth and address that go together, only to test software: a DNI can match a real one by chance",
      es: "Personas inventadas completas, con nombre, correo, fecha de nacimiento y dirección que encajan, solo para probar programas: algún DNI puede coincidir por azar con uno real",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/people.js"),
  },
  percentages: {
    name: { en: "Percentages", es: "Porcentajes" },
    about: {
      en: "Type two numbers to see all their percentages: discounts, increases and prices without VAT",
      es: "Escribe dos números y mira todos sus porcentajes: descuentos, subidas y precios sin IVA",
    },
    category: "numbers",
    takes: [
      { id: "x", type: "text" },
      { id: "y", type: "text" },
    ],
    load: () => import("../tools/percentages.js"),
  },
  phones: {
    name: { en: "Test phone numbers", es: "Teléfonos de prueba" },
    about: {
      en: "Well-formed numbers of any country. A few countries keep some that nobody has, and those are used there",
      es: "Números bien formados de cualquier país. Algunos países reservan unos que no son de nadie, y ahí se usan esos",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/phones.js"),
  },
  photoData: {
    name: { en: "Remove photo metadata", es: "Quitar los metadatos de una foto" },
    about: {
      en: "See and remove the location, camera, dates and other hidden data, without losing quality",
      es: "Mira y quita la ubicación, la cámara, las fechas y otros datos ocultos, sin perder calidad",
    },
    category: "images",
    takes: [{ id: "files", type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true }],
    load: () => import("../tools/photo-data.js"),
  },
  pkce: {
    name: { en: "PKCE for OAuth", es: "PKCE para OAuth" },
    about: {
      en: "Create a code verifier and its challenge, or compute the challenge of yours",
      es: "Crea un code verifier y su challenge, o calcula el challenge del tuyo",
    },
    category: "security",
    again: true,
    takes: [],
    load: () => import("../tools/pkce.js"),
  },
  plantuml: {
    name: { en: "PlantUML to Mermaid", es: "PlantUML a Mermaid" },
    about: {
      en: "Convert a diagram to Mermaid, which GitHub draws in any Markdown file, and see what is lost",
      es: "Convierte un diagrama a Mermaid, que GitHub dibuja en cualquier archivo Markdown, y mira qué se pierde",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/plantuml.js"),
  },
  qr: {
    name: { en: "QR code", es: "Código QR" },
    about: {
      en: "Make a QR code for a link, a text, a Wi-Fi network or a contact, as SVG and PNG",
      es: "Crea un código QR para un enlace, un texto, una red wifi o un contacto, en SVG y PNG",
    },
    category: "images",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/qr.js"),
  },
  qrRead: {
    name: { en: "Read a QR code", es: "Leer un código QR" },
    about: {
      en: "See what a QR code in a photo or a screenshot says, without opening its link",
      es: "Mira lo que dice un código QR de una foto o una captura, sin abrir su enlace",
    },
    category: "images",
    takes: [{ id: "file", type: "file", accept: "image/*" }],
    load: () => import("../tools/qr-read.js"),
  },
  randomBytes: {
    name: { en: "Random keys and secrets", es: "Claves y secretos aleatorios" },
    about: {
      en: "Random bytes for API keys and session secrets, like openssl rand",
      es: "Bytes aleatorios para claves de API y secretos de sesión, como openssl rand",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/random-bytes.js"),
  },
  randomDates: {
    name: { en: "Random dates", es: "Fechas al azar" },
    about: {
      en: "Dates between two days, with or without the time, to fill test data",
      es: "Fechas entre dos días, con o sin hora, para rellenar datos de prueba",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/random-dates.js"),
  },
  ratio: {
    name: { en: "Aspect ratio", es: "Relación de aspecto" },
    about: {
      en: "Simplify a size to its ratio and resize it without distortion",
      es: "Reduce un tamaño a su proporción y cámbialo sin deformarlo",
    },
    category: "css",
    takes: [],
    load: () => import("../tools/ratio.js"),
  },
  regex: {
    name: { en: "Regular expression tester", es: "Probar expresiones regulares" },
    about: {
      en: "Find or replace with a JavaScript regular expression and see its groups",
      es: "Busca o reemplaza con una expresión regular de JavaScript y mira sus grupos",
    },
    category: "text",
    takes: [
      { id: "pattern", type: "text" },
      { id: "text", type: "textarea" },
    ],
    load: () => import("../tools/regex.js"),
  },
  rem: {
    name: { en: "px to rem", es: "px a rem" },
    about: {
      en: "Convert pixels to rem, or back, in one value or a whole style sheet",
      es: "Pasa píxeles a rem, o al revés, en un valor o en toda una hoja de estilos",
    },
    category: "css",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/rem.js"),
  },
  scale: {
    name: { en: "Color scale", es: "Escala de color" },
    about: {
      en: "Make eleven even shades of a color, from 50 to 950, as CSS variables",
      es: "Crea once tonos regulares de un color, del 50 al 950, como variables CSS",
    },
    category: "css",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/scale.js"),
  },
  semver: {
    name: { en: "Semantic versions", es: "Versiones semánticas" },
    about: {
      en: "Sort versions and see which ones an npm range such as ^1.2.0 accepts",
      es: "Ordena versiones y mira cuáles acepta un rango de npm como ^1.2.0",
    },
    category: "text",
    takes: [
      { id: "text", type: "textarea" },
      { id: "range", type: "text" },
    ],
    load: () => import("../tools/semver.js"),
  },
  shareTags: {
    name: { en: "Meta tags to share a page", es: "Etiquetas para compartir una página" },
    about: {
      en: "Write the Open Graph tags that give a link its title, text and image, or check those of a page",
      es: "Escribe las etiquetas Open Graph que dan a un enlace su título, texto e imagen, o revisa las de una página",
    },
    category: "web",
    takes: [
      { id: "html", type: "textarea" },
      { id: "title", type: "text" },
      { id: "description", type: "text" },
      { id: "url", type: "text" },
      { id: "image", type: "text" },
      { id: "alt", type: "text" },
      { id: "site", type: "text" },
      { id: "picture", type: "file", accept: "image/*" },
    ],
    load: () => import("../tools/share-tags.js"),
  },
  slug: {
    name: { en: "Slug maker", es: "Crear slugs" },
    about: {
      en: "Turn titles into short names for web addresses and files",
      es: "Convierte títulos en nombres para direcciones web y archivos",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/slug.js"),
  },
  spanishId: {
    name: { en: "DNI, NIE and CIF generator", es: "Generar DNI, NIE y CIF" },
    about: {
      en: "Spanish ID numbers with the right letter, only to test software: one can match a real one by chance",
      es: "Números con la letra correcta, solo para probar programas: alguno puede coincidir por azar con uno real",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/spanish-id.js"),
  },
  spanishIdCheck: {
    name: { en: "DNI, NIE and CIF validator", es: "Validar DNI, NIE y CIF" },
    about: {
      en: "See if the letter or digit at the end is right, or what is wrong. It cannot tell if the number exists",
      es: "Si la letra o el dígito final es correcto, y qué falla. No dice si el número existe",
    },
    category: "generate",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/spanish-id-check.js"),
  },
  specificity: {
    name: { en: "CSS specificity", es: "Especificidad de CSS" },
    about: {
      en: "See which selector wins, with :is(), :where(), :not() and :has()",
      es: "Mira qué selector gana, con :is(), :where(), :not() y :has()",
    },
    category: "css",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/specificity.js"),
  },
  sql: {
    name: { en: "SQL formatter", es: "Formatear SQL" },
    about: {
      en: "Put a query in order, with a line for each part, or in a single line",
      es: "Ordena una consulta, con una línea para cada parte, o ponla en una sola línea",
    },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/sql.js"),
  },
  sshKey: {
    name: { en: "SSH public keys", es: "Claves públicas SSH" },
    about: {
      en: "Fingerprint, type and size of SSH keys, as ssh-keygen shows them",
      es: "Huella, tipo y tamaño de claves SSH, como las muestra ssh-keygen",
    },
    category: "security",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/ssh-key.js"),
  },
  svg: {
    name: { en: "SVG to CSS", es: "SVG a CSS" },
    about: {
      en: "Put an SVG image inside a style sheet or an address, without Base64",
      es: "Mete una imagen SVG en una hoja de estilos o una dirección, sin Base64",
    },
    category: "css",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/svg.js"),
  },
  testCards: {
    name: { en: "Test card numbers", es: "Tarjetas de prueba" },
    about: {
      en: "The public numbers that Stripe gives to test payments, good and failed. They never move money",
      es: "Los números públicos que da Stripe para probar pagos, buenos y fallidos. Nunca mueven dinero",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/test-cards.js"),
  },
  timestamp: {
    name: { en: "Unix timestamp", es: "Fecha Unix" },
    about: {
      en: "Turn a timestamp into a date, or a date into a timestamp",
      es: "Pasa una marca de tiempo a fecha, o al revés",
    },
    category: "time",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/timestamp.js"),
  },
  timezones: {
    name: { en: "Time zone converter", es: "Conversor de zonas horarias" },
    about: {
      en: "See what time it is elsewhere at a given date and time",
      es: "Mira qué hora será en otro lugar en una fecha y hora",
    },
    category: "time",
    takes: [{ id: "when", type: "datetime-local" }],
    load: () => import("../tools/timezones.js"),
  },
  toml: {
    name: { en: "TOML to JSON", es: "TOML a JSON" },
    about: { en: "Check a TOML file and read it as JSON", es: "Comprueba un archivo TOML y léelo como JSON" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/toml.js"),
  },
  totp: {
    name: { en: "Two-step codes (TOTP)", es: "Códigos de dos pasos (TOTP)" },
    about: {
      en: "The code an authenticator app shows for a secret, to test your sign-in",
      es: "El código que muestra una aplicación de autenticación, para probar tu inicio de sesión",
    },
    category: "security",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/totp.js"),
  },
  transfer: {
    name: { en: "Download time", es: "Tiempo de descarga" },
    about: {
      en: "How long a file takes to download or upload at a given speed",
      es: "Cuánto tarda en bajar o subir un archivo a una velocidad",
    },
    category: "web",
    takes: [],
    load: () => import("../tools/transfer.js"),
  },
  unicode: {
    name: { en: "Unicode inspector", es: "Inspector Unicode" },
    about: {
      en: "Find invisible characters and see the code of each one",
      es: "Encuentra caracteres invisibles y mira el código de cada uno",
    },
    category: "text",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/unicode.js"),
  },
  url: {
    name: { en: "URL parts", es: "Partes de una URL" },
    about: {
      en: "Split a web address into host, path and query parameters",
      es: "Separa una dirección web en servidor, ruta y parámetros",
    },
    category: "web",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/url.js"),
  },
  urlEncode: {
    name: { en: "URL encoder", es: "Codificar URL" },
    about: {
      en: "Encode text for a web address with %20 and the like, or decode it",
      es: "Codifica texto para una dirección web con %20 y similares, o descodifícalo",
    },
    category: "encode",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/url-encode.js"),
  },
  uuid: {
    name: { en: "UUID generator", es: "Generar UUID" },
    about: {
      en: "Create random (v4) or time-ordered (v7) UUIDs",
      es: "Crea UUID aleatorios (v4) u ordenados por fecha (v7)",
    },
    category: "generate",
    again: true,
    takes: [],
    load: () => import("../tools/uuid.js"),
  },
  uuidInspect: {
    name: { en: "UUID inspector", es: "Inspeccionar UUID" },
    about: {
      en: "See the version of a UUID and the date inside it",
      es: "Mira la versión de un UUID y la fecha que lleva dentro",
    },
    category: "security",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/uuid-inspect.js"),
  },
  week: {
    name: { en: "Week number", es: "Número de semana" },
    about: {
      en: "Find the ISO week of a date, or the dates of a week",
      es: "Encuentra la semana ISO de una fecha, o las fechas de una semana",
    },
    category: "time",
    takes: [{ id: "text", type: "text" }],
    load: () => import("../tools/week.js"),
  },
  xml: {
    name: { en: "XML formatter", es: "Formatear XML" },
    about: { en: "Check XML and make it readable or compact", es: "Comprueba un XML y hazlo legible o compacto" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/xml.js"),
  },
  yaml: {
    name: { en: "YAML and JSON", es: "YAML y JSON" },
    about: { en: "Convert YAML to JSON, or JSON to YAML", es: "Convierte YAML en JSON, o JSON en YAML" },
    category: "data",
    takes: [{ id: "text", type: "textarea" }],
    load: () => import("../tools/yaml.js"),
  },
};
