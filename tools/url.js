import { fail } from "./fail.js";
import { ordered } from "./key-order.js";

const PORTS = { "http:": "80", "https:": "443", "ws:": "80", "wss:": "443", "ftp:": "21" };

const decoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

function readAddress(text) {
  // Addresses are often pasted without https://. The dot tells them from mailto: and the like.
  const isBare = /^(?:localhost|\[[\da-f:.]+\]|[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)(?::\d+)?(?:[/?#]|$)/iu.test(text);
  try {
    return new URL(isBare ? `https://${text}` : text);
  } catch {
    throw fail(
      "This is not a full web address, such as https://example.com/page.",
      "Esto no es una dirección web completa, como https://example.com/pagina.",
    );
  }
}

// The browser joins the lines of an address, and two addresses would become one.
function checkOnlyOne(text) {
  const [, ...others] = text.split(/\s+/);
  if (!others.some((line) => /^[a-z][a-z\d+.-]*:\/\//i.test(line))) return;
  throw fail("There is more than one address. Leave only one.", "Hay más de una dirección. Deja solo una.");
}

export default {
  name: { en: "URL parts", es: "Partes de una URL" },
  about: {
    en: "Split a web address into host, path and query parameters",
    es: "Separa una dirección web en servidor, ruta y parámetros",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Web address", es: "Dirección web" },
      example: "https://shop.example.com:8443/caf%C3%A9/menu?size=large&tag=new&tag=hot%20drink#prices",
    },
  ],

  run({ text }) {
    const input = text.trim();
    checkOnlyOne(input);
    // Only the end of an address, such as ?a=1&b=2, has only parameters.
    const isQuery = input.startsWith("?");
    const url = isQuery ? new URL(input, "https://example.com") : readAddress(input);
    const pairs = [...url.searchParams];
    const names = [...new Set(pairs.map(([name]) => name))];
    const query = names.map((name) => {
      const all = url.searchParams.getAll(name);
      return [name, all.length > 1 ? all : all[0]];
    });
    const place = [
      { label: { en: "Address", es: "Dirección" }, value: url.href },
      { label: { en: "Protocol", es: "Protocolo" }, value: url.protocol.slice(0, -1) },
      { label: { en: "User", es: "Usuario" }, value: decoded(url.username) },
      { label: { en: "Password", es: "Contraseña" }, value: decoded(url.password) },
      { label: { en: "Host", es: "Servidor" }, value: url.hostname },
      { label: { en: "Port", es: "Puerto" }, value: url.port || (url.hostname && PORTS[url.protocol]) || "" },
      { label: { en: "Path", es: "Ruta" }, value: decoded(url.pathname) },
    ];
    return [
      ...(isQuery ? [] : place),
      {
        label: { en: "Query parameters", es: "Parámetros" },
        value: pairs.map(([name, value]) => `${name} = ${value}`).join("\n"),
      },
      {
        label: { en: "Query parameters as JSON", es: "Parámetros en JSON" },
        value: pairs.length ? JSON.stringify(ordered(new Map(query)), null, 2) : "",
      },
      { label: { en: "Fragment", es: "Fragmento" }, value: decoded(url.hash.slice(1)) },
    ].filter((part) => part.value);
  },
};
