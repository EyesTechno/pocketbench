import { fail } from "./fail.js";

const PORTS = { "http:": "80", "https:": "443", "ws:": "80", "wss:": "443", "ftp:": "21" };

const decoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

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
    // Addresses are often pasted without https://. The dot tells them from mailto: and the like.
    const bare = /^(?:localhost|[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)(?::\d+)?(?:[/?#]|$)/iu.test(input);
    let url;
    try {
      url = new URL(bare ? `https://${input}` : input);
    } catch {
      throw fail(
        "This is not a full web address, such as https://example.com/page.",
        "Esto no es una dirección web completa, como https://example.com/pagina.",
      );
    }
    const pairs = [...url.searchParams];
    const names = [...new Set(pairs.map(([name]) => name))];
    const query = Object.fromEntries(
      names.map((name) => {
        const all = url.searchParams.getAll(name);
        return [name, all.length > 1 ? all : all[0]];
      }),
    );
    return [
      { label: { en: "Address", es: "Dirección" }, value: url.href },
      { label: { en: "Protocol", es: "Protocolo" }, value: url.protocol.slice(0, -1) },
      { label: { en: "User", es: "Usuario" }, value: decoded(url.username) },
      { label: { en: "Password", es: "Contraseña" }, value: decoded(url.password) },
      { label: { en: "Host", es: "Servidor" }, value: url.hostname },
      { label: { en: "Port", es: "Puerto" }, value: url.port || (url.hostname && PORTS[url.protocol]) || "" },
      { label: { en: "Path", es: "Ruta" }, value: decoded(url.pathname) },
      {
        label: { en: "Query parameters", es: "Parámetros" },
        value: pairs.map(([name, value]) => `${name} = ${value}`).join("\n"),
      },
      {
        label: { en: "Query parameters as JSON", es: "Parámetros en JSON" },
        value: pairs.length ? JSON.stringify(query, null, 2) : "",
      },
      { label: { en: "Fragment", es: "Fragmento" }, value: decoded(url.hash.slice(1)) },
    ].filter((part) => part.value);
  },
};
