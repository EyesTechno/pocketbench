import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";
import keywords from "../tools/keywords.js";
import { search, searchClosest } from "../tools/search.js";

test("finds tools by the words people use", () => {
  const known = {
    epoch: "timestamp",
    guid: "uuid",
    sha256: "hash",
    "pretty print": "json",
    minify: "json",
    yml: "yaml",
    tsv: "csv",
    dotenv: "env",
    "2fa": "totp",
    ssl: "certificate",
    subnet: "cidr",
    palette: "scale",
    colour: "color",
    emoji: "unicode",
    "data uri": "dataUrl",
    megabytes: "byteUnits",
    crontab: "cron",
    dedupe: "lines",
    snowflake: "idDate",
    "query string": "url",
    a11y: "contrast",
    placeholder: "lorem",
    camelcase: "cases",
    contraseña: "password",
    contrasena: "password",
    dni: "spanishId",
    nif: "spanishId",
    cif: "spanishId",
    "validar dni": "spanishIdCheck",
    "letra dni": "spanishIdCheck",
    nombres: "names",
    apellidos: "names",
    faker: "people",
    "personas falsas": "people",
    correos: "emails",
    "fake email": "emails",
    username: "emails",
    teléfono: "phones",
    mobile: "phones",
    iban: "iban",
    "cuenta bancaria": "iban",
    "credit card": "testCards",
    tarjeta: "testCards",
    "código postal": "addresses",
    zip: "addresses",
    birthday: "randomDates",
    "fechas aleatorias": "randomDates",
    diceware: "passphrase",
    "frase de contraseña": "passphrase",
    "minify css": "css",
    "docker compose": "dockerRun",
    composerize: "dockerRun",
    gunzip: "gzip",
    descomprimir: "gzip",
    "formatear css": "css",
    percent: "percentages",
    discount: "percentages",
    porcentaje: "percentages",
    iva: "percentages",
  };
  for (const [text, id] of Object.entries(known)) {
    assert.ok(search(tools, text, "en").slice(0, 4).includes(id), `${text}: ${search(tools, text, "en")}`);
  }
});

test("puts the best match first", () => {
  assert.equal(search(tools, "regex", "en")[0], "regex");
  assert.equal(search(tools, "diff", "en").slice(0, 2).sort().join(), "diff,jsonDiff");
  assert.equal(search(tools, "yaml", "es")[0], "yaml");
  assert.ok(!search(tools, "ip", "en").includes("escapes"));
  assert.match(search(tools, "json", "en")[0], /^json/);
  assert.equal(search(tools, "", "en").length, Object.keys(tools).length);
  assert.deepEqual(search(tools, "zzzz", "en"), []);
});

test("finds the tools for images and files by what people want to do", () => {
  const known = {
    "png to base64": "imageBase64",
    "png a base64": "imageBase64",
    "imagen a base64": "imageBase64",
    "jpg base64": "imageBase64",
    "base64 to png": "dataUrl",
    "base64 a imagen": "dataUrl",
    "base64 decoder": "dataUrl",
    "png to jpg": "imageConvert",
    "png a jpg": "imageConvert",
    "svg to png": "imageConvert",
    "convertir webp": "imageConvert",
    "comprimir imagen": "imageConvert",
    "resize image": "imageConvert",
    "redimensionar foto": "imageConvert",
    "compress png": "imageConvert",
    "markdown to html": "markdown",
    "markdown a html": "markdown",
    "md viewer": "markdown",
    "markdown preview": "markdown",
    bcrypt: "bcrypt",
    htpasswd: "bcrypt",
    "ssh key generator": "keyPair",
    "generar clave ssh": "keyPair",
    "sql formatter": "sql",
    "formatear sql": "sql",
    "beautify query": "sql",
    qr: "qr",
    "generar qr": "qr",
    "qr wifi": "qr",
    "leer qr": "qrRead",
    "scan qr": "qrRead",
    "escanear qr": "qrRead",
    "jpg to pdf": "imagesPdf",
    "jpg a pdf": "imagesPdf",
    "fotos a pdf": "imagesPdf",
    "unir imágenes en pdf": "imagesPdf",
    "merge pdf": "pdfPages",
    "split pdf": "pdfPages",
    "rotate pdf": "pdfPages",
    "unir pdf": "pdfPages",
    "dividir pdf": "pdfPages",
    "girar pdf": "pdfPages",
    "png to ico": "favicon",
    "png a ico": "favicon",
    "app icon": "favicon",
    "image color picker": "imageColors",
    "color de una imagen": "imageColors",
    cuentagotas: "imageColors",
    exif: "photoData",
    "quitar ubicación de una foto": "photoData",
    "remove location from photo": "photoData",
    "borrar metadatos": "photoData",
    "data uri": "dataUrl",
    "crop image": "crop",
    "recortar imagen": "crop",
    "rotate image": "crop",
    "girar foto": "crop",
  };
  for (const [text, id] of Object.entries(known)) {
    assert.ok(search(tools, text, "es").slice(0, 3).includes(id), `${text}: ${search(tools, text, "es")}`);
  }
});

// What people type on other sites: "generator", "converter", "online", or a question.
test("finds a tool by a sentence and by any word for what it does", () => {
  const known = {
    "json validator": "json",
    "json viewer online": "json",
    "visor de json": "json",
    "hex to rgb": "color",
    "hex a rgb": "color",
    "password generator": "password",
    "generador de contraseñas": "password",
    "uuid generator": "uuid",
    "uuid decoder": "uuidInspect",
    "validar uuid": "uuidInspect",
    "jwt debugger": "jwt",
    "word counter": "count",
    "contador de palabras": "count",
    "timestamp converter": "timestamp",
    "current timestamp": "timestamp",
    "cron generator": "cron",
    "regex tester": "regex",
    "probar regex": "regex",
    "chmod calculator": "chmod",
    "calculadora de porcentajes": "percentages",
    "md5 generator": "checksum",
    "sha256 generator": "hash",
    "remove duplicate lines": "lines",
    "eliminar líneas duplicadas": "lines",
    "sort alphabetically": "lines",
    "convertir a mayúsculas": "cases",
    "fake name generator": "names",
    "nombres aleatorios": "names",
    "validador yaml": "yaml",
    "what week is it": "week",
    "en qué semana estamos": "week",
    "how many days between dates": "dates",
    "google authenticator": "totp",
    "zero width space": "unicode",
    "huso horario": "timezones",
    "png to jpg": "imageConvert",
    "diff checker": "diff",
    "calculadora de subredes": "cidr",
    plantuml: "plantuml",
    puml: "plantuml",
    mermaid: "plantuml",
    "plantuml to mermaid": "plantuml",
    "convertir plantuml a mermaid": "plantuml",
    "puml converter": "plantuml",
    "uml diagram": "plantuml",
    "diagrama de secuencia": "plantuml",
    "diagrama de clases": "plantuml",
    "sequence diagram": "plantuml",
    "mermaid github": "plantuml",
    mindmap: "plantuml",
    "mapa mental": "plantuml",
  };
  for (const [text, id] of Object.entries(known)) {
    for (const lang of ["en", "es"]) {
      const found = search(tools, text, lang);
      assert.ok(found.slice(0, 3).includes(id), `${text} (${lang}): ${found}`);
    }
  }
});

test("puts the tools for every day before others that match the same", () => {
  assert.equal(search(tools, "json", "en")[0], "json");
  assert.equal(search(tools, "json", "es")[0], "json");
});

test("offers the closest tools when none has every word", () => {
  assert.deepEqual(search(tools, "cmyk to rgb", "en"), []);
  assert.equal(searchClosest(tools, "cmyk to rgb", "en")[0], "color");
  assert.equal(searchClosest(tools, "curl to python", "en")[0], "curl");
  assert.deepEqual(searchClosest(tools, "zzzz", "en"), []);
  assert.deepEqual(searchClosest(tools, "zzzz generator online", "en"), []);
});

test("keywords belong to a tool", () => {
  for (const id of Object.keys(keywords)) assert.ok(Object.hasOwn(tools, id), id);
});
