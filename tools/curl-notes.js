// What curl to fetch says about a command.
import { fail } from "./fail.js";

// They go as comments at the start of the code.
export const NOTES = {
  blob: (field) => ({
    en: `fetch adds filename="blob" to the field ${field}: it is the only way to give it a type.`,
    es: `fetch añade filename="blob" al campo ${field}: solo así puede llevar un tipo.`,
  }),
  insecure: {
    en: "fetch always checks the certificate: there is no equivalent of --insecure.",
    es: "fetch siempre comprueba el certificado: no hay equivalente de --insecure.",
  },
  bytes: {
    en: "The body goes as bytes so that fetch does not add a Content-Type.",
    es: "El cuerpo va en bytes para que fetch no añada un Content-Type.",
  },
  lines: (field) => ({
    en: `fetch changes each line break of the field ${field} to \\r\\n, and curl does not.`,
    es: `fetch cambia cada salto de línea del campo ${field} por \\r\\n, y curl no.`,
  }),
  ignored: {
    en: "Browsers ignore some of these headers. They work in Node.js and similar.",
    es: "El navegador ignora algunas de estas cabeceras. Funcionan en Node.js y similares.",
  },
  bytesOfHeader: {
    en: "In a header, fetch takes one letter for each byte, so other letters look different here.",
    es: "En una cabecera, fetch usa una letra por byte, así que las demás letras se ven distintas aquí.",
  },
  variables: (names) => ({
    en: `The shell puts a value in place of ${names}. Here you have to write it.`,
    es: `La terminal pone un valor en lugar de ${names}. Aquí tienes que escribirlo.`,
  }),
};

export const noFile = () =>
  fail(
    "fetch cannot read a file by its name. Put its contents in the command.",
    "fetch no puede leer un archivo por su nombre. Pon su contenido en la orden.",
  );

// Once encoded, nobody could find $NAME in the code to write its value.
export function refuseVariables({ variables }, text) {
  const variable = variables.find((name) => text.includes(name));
  if (!variable) return;
  throw fail(
    `Write the value of ${variable} in the command: this part goes encoded.`,
    `Escribe el valor de ${variable} en la orden: esta parte va codificada.`,
  );
}
