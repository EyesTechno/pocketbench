import { fail } from "./fail.js";
import { smallPng } from "./png-small.js";

// A reader finds the code by the empty space around it, which has to be four squares wide.
const EDGE = 4;
const is = (kind) => ({ type }) => type === kind;

const wifi = (text) => text.replace(/[\\;,:"]/g, "\\$&");
const card = (text) => text.trim().replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

// What goes inside, written as phones expect it.
function content(v) {
  if (v.type === "wifi") {
    if (!v.network) throw fail("Type the name of the network.", "Escribe el nombre de la red.");
    if (v.security !== "nopass" && !v.key) throw fail("Type the password of the network, or choose that it has none.", "Escribe la contraseña de la red o elige que no tiene.");
    return `WIFI:T:${v.security};S:${wifi(v.network)};${v.security === "nopass" ? "" : `P:${wifi(v.key)};`}${v.hidden ? "H:true;" : ""};`;
  }
  if (v.type === "contact") {
    if (!v.name.trim()) throw fail("Type the name of the person.", "Escribe el nombre de la persona.");
    const [first, ...rest] = v.name.trim().split(/\s+/);
    return ["BEGIN:VCARD", "VERSION:3.0", `N:${card(rest.join(" "))};${card(first)};;;`, `FN:${card(v.name)}`, ...[["ORG", v.company], ["TEL", v.phone], ["EMAIL", v.email], ["URL", v.url]].filter(([, text]) => text.trim()).map(([key, text]) => `${key}:${card(text)}`), "END:VCARD"].join("\r\n");
  }
  if (!v.text) throw fail("Type a text or an address.", "Escribe un texto o una dirección.");
  return v.text;
}

export default {
  name: { en: "QR code", es: "Código QR" },
  about: { en: "Make a QR code for a link, a text, a Wi-Fi network or a contact, as SVG and PNG", es: "Crea un código QR para un enlace, un texto, una red wifi o un contacto, en SVG y PNG" },
  category: "images",
  fields: [
    { id: "type", type: "select", label: { en: "For", es: "Para" }, options: { text: { en: "A link or a text", es: "Un enlace o un texto" }, wifi: { en: "A Wi-Fi network", es: "Una red wifi" }, contact: { en: "A contact", es: "Un contacto" } } },
    { id: "text", type: "textarea", label: { en: "Link or text", es: "Enlace o texto" }, example: "https://example.com", when: is("text") },
    { id: "network", type: "text", label: { en: "Name of the network", es: "Nombre de la red" }, when: is("wifi") },
    { id: "security", type: "select", label: { en: "Security", es: "Seguridad" }, options: { WPA: { en: "WPA, WPA2 or WPA3 (the usual one)", es: "WPA, WPA2 o WPA3 (lo normal)" }, WEP: { en: "WEP (old)", es: "WEP (antigua)" }, nopass: { en: "No password", es: "Sin contraseña" } }, when: is("wifi") },
    { id: "key", type: "text", label: { en: "Password", es: "Contraseña" }, when: ({ type, security }) => type === "wifi" && security !== "nopass" },
    { id: "hidden", type: "checkbox", label: { en: "The network does not show its name", es: "La red no muestra su nombre" }, when: is("wifi") },
    { id: "name", type: "text", label: { en: "Name", es: "Nombre" }, when: is("contact") },
    { id: "phone", type: "text", label: { en: "Phone (optional)", es: "Teléfono (opcional)" }, when: is("contact") },
    { id: "email", type: "text", label: { en: "Email (optional)", es: "Correo (opcional)" }, when: is("contact") },
    { id: "company", type: "text", label: { en: "Company (optional)", es: "Empresa (opcional)" }, when: is("contact") },
    { id: "url", type: "text", label: { en: "Website (optional)", es: "Página web (opcional)" }, when: is("contact") },
    { id: "level", type: "select", label: { en: "Damage it can take", es: "Daño que aguanta" }, options: { medium: { en: "15%, the usual one", es: "15 %, lo normal" }, low: { en: "7%, for a smaller code", es: "7 %, para un código más pequeño" }, quartile: { en: "25%", es: "25 %" }, high: { en: "30%, to print it or put a logo on it", es: "30 %, para imprimirlo o ponerle un logo encima" } } },
  ],
  async run(values) {
    const inside = content(values), { encodeQR } = await import("./vendor/qr/index.js");
    let rows;
    try { rows = encodeQR(inside, "raw", { ecc: values.level, border: EDGE }); } catch { throw fail("This is too long for a QR code. Use a shorter text, or choose that it can take less damage.", "Esto es demasiado largo para un código QR. Usa un texto más corto o elige que aguante menos daño."); }
    const size = rows.length;
    // Each run of dark squares is one rectangle.
    const path = rows.flatMap((row, y) => [...row.map((dark) => (dark ? 1 : 0)).join("").matchAll(/1+/g)].map((m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`)).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${path}"/></svg>`;
    const scale = Math.ceil(1000 / size), side = size * scale, pixels = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let y = 0, i = 0; y < side; y++) for (let x = 0; x < side; x++, i += 4) if (rows[Math.floor(y / scale)][Math.floor(x / scale)]) pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
    const png = await smallPng(pixels, side, side);
    const preview = () => { const image = Object.assign(document.createElement("img"), { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, className: "picture qr", alt: inside.length > 100 ? `${inside.slice(0, 100)}…` : inside }); return image; };
    return [
      { label: { en: "PNG", es: "PNG" }, value: `${side} × ${side} px`, blob: png, file: "qr.png", preview },
      { label: { en: "SVG, for any size", es: "SVG, para cualquier tamaño" }, value: svg, show: `${svg.slice(0, 200)}…`, file: "qr.svg" },
      ...(values.type === "text" ? [] : [{ label: { en: "What it says", es: "Lo que dice" }, value: inside.replace(/\r\n/g, "\n") }]),
    ];
  },
};
