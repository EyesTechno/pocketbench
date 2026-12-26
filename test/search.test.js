import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";
import keywords from "../tools/keywords.js";
import { search } from "../tools/search.js";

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

test("keywords belong to a tool", () => {
  for (const id of Object.keys(keywords)) assert.ok(Object.hasOwn(tools, id), id);
});
