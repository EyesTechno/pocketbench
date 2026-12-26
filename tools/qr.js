import { element } from "./element.js";
import { fail } from "./fail.js";
import { smallPng } from "./png-small.js";

// A reader finds the code by the empty space around it, which has to be four squares wide.
const EDGE = 4;

const PNG_SIDE = 1000; // At least, in pixels.
const MOST_SPOKEN = 100;

const isType =
  (wanted) =>
  ({ type }) =>
    type === wanted;

const escapeWifi = (text) => text.replace(/[\\;,:"]/g, "\\$&");

const escapeCard = (text) =>
  text
    .trim()
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r?\n/g, "\\n");

function writeWifi({ network, security, key, hidden }) {
  if (!network) throw fail("Type the name of the network.", "Escribe el nombre de la red.");
  const isOpen = security === "nopass";
  if (!isOpen && !key) {
    throw fail(
      "Type the password of the network, or choose that it has none.",
      "Escribe la contraseña de la red o elige que no tiene.",
    );
  }
  const parts = [`T:${security}`, `S:${escapeWifi(network)}`];
  if (!isOpen) parts.push(`P:${escapeWifi(key)}`);
  if (hidden) parts.push("H:true");
  return `WIFI:${parts.join(";")};;`;
}

function writeContact({ name, company, phone, email, url }) {
  if (!name.trim()) throw fail("Type the name of the person.", "Escribe el nombre de la persona.");
  const [first, ...rest] = name.trim().split(/\s+/);
  const optional = Object.entries({ ORG: company, TEL: phone, EMAIL: email, URL: url });
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeCard(rest.join(" "))};${escapeCard(first)};;;`,
    `FN:${escapeCard(name)}`,
    ...optional.filter(([, text]) => text.trim()).map(([key, text]) => `${key}:${escapeCard(text)}`),
    "END:VCARD",
  ].join("\r\n");
}

// What goes inside, written as phones expect it.
function writeContent(values) {
  if (values.type === "wifi") return writeWifi(values);
  if (values.type === "contact") return writeContact(values);
  if (!values.text) throw fail("Type a text or an address.", "Escribe un texto o una dirección.");
  return values.text;
}

// `rows` has true for each dark square.
function drawSvg(rows) {
  const size = rows.length;
  // Each run of dark squares is one rectangle.
  const drawRow = (row, y) => {
    const runs = row
      .map((isDark) => (isDark ? "1" : "0"))
      .join("")
      .matchAll(/1+/g);
    return Array.from(runs, ({ index, 0: run }) => `M${index} ${y}h${run.length}v1h-${run.length}z`).join("");
  };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">`,
    `<path fill="#fff" d="M0 0h${size}v${size}H0z"/>`,
    `<path d="${rows.map(drawRow).join("")}"/>`,
    "</svg>",
  ].join("");
}

async function drawPng(rows) {
  const scale = Math.ceil(PNG_SIDE / rows.length);
  const side = rows.length * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const at = (y * side + x) * 4;
      if (rows[Math.floor(y / scale)][Math.floor(x / scale)]) pixels.fill(0, at, at + 3);
    }
  }
  return { side, blob: await smallPng(pixels, side, side) };
}

export default {
  name: { en: "QR code", es: "Código QR" },
  about: {
    en: "Make a QR code for a link, a text, a Wi-Fi network or a contact, as SVG and PNG",
    es: "Crea un código QR para un enlace, un texto, una red wifi o un contacto, en SVG y PNG",
  },
  category: "images",
  fields: [
    {
      id: "type",
      type: "select",
      label: { en: "For", es: "Para" },
      options: {
        text: { en: "A link or a text", es: "Un enlace o un texto" },
        wifi: { en: "A Wi-Fi network", es: "Una red wifi" },
        contact: { en: "A contact", es: "Un contacto" },
      },
    },
    {
      id: "text",
      type: "textarea",
      label: { en: "Link or text", es: "Enlace o texto" },
      example: "https://example.com",
      when: isType("text"),
    },
    {
      id: "network",
      type: "text",
      label: { en: "Name of the network", es: "Nombre de la red" },
      when: isType("wifi"),
    },
    {
      id: "security",
      type: "select",
      label: { en: "Security", es: "Seguridad" },
      options: {
        WPA: { en: "WPA, WPA2 or WPA3 (the usual one)", es: "WPA, WPA2 o WPA3 (lo normal)" },
        WEP: { en: "WEP (old)", es: "WEP (antigua)" },
        nopass: { en: "No password", es: "Sin contraseña" },
      },
      when: isType("wifi"),
    },
    {
      id: "key",
      type: "text",
      label: { en: "Password", es: "Contraseña" },
      when: ({ type, security }) => type === "wifi" && security !== "nopass",
    },
    {
      id: "hidden",
      type: "checkbox",
      label: { en: "The network does not show its name", es: "La red no muestra su nombre" },
      when: isType("wifi"),
    },
    {
      id: "name",
      type: "text",
      label: { en: "Name", es: "Nombre" },
      when: isType("contact"),
    },
    {
      id: "phone",
      type: "text",
      label: { en: "Phone (optional)", es: "Teléfono (opcional)" },
      when: isType("contact"),
    },
    {
      id: "email",
      type: "text",
      label: { en: "Email (optional)", es: "Correo (opcional)" },
      when: isType("contact"),
    },
    {
      id: "company",
      type: "text",
      label: { en: "Company (optional)", es: "Empresa (opcional)" },
      when: isType("contact"),
    },
    {
      id: "url",
      type: "text",
      label: { en: "Website (optional)", es: "Página web (opcional)" },
      when: isType("contact"),
    },
    {
      id: "level",
      type: "select",
      label: { en: "Damage it can take", es: "Daño que aguanta" },
      options: {
        medium: { en: "15%, the usual one", es: "15 %, lo normal" },
        low: { en: "7%, for a smaller code", es: "7 %, para un código más pequeño" },
        quartile: { en: "25%", es: "25 %" },
        high: {
          en: "30%, to print it or put a logo on it",
          es: "30 %, para imprimirlo o ponerle un logo encima",
        },
      },
    },
  ],

  async run(values) {
    const inside = writeContent(values);
    const { encodeQR } = await import("./vendor/qr/index.js");
    let rows;
    try {
      rows = encodeQR(inside, "raw", { ecc: values.level, border: EDGE });
    } catch {
      throw fail(
        "This is too long for a QR code. Use a shorter text, or choose that it can take less damage.",
        "Esto es demasiado largo para un código QR. Usa un texto más corto o elige que aguante menos daño.",
      );
    }
    const svg = drawSvg(rows);
    const { side, blob } = await drawPng(rows);
    const preview = () =>
      element("img", {
        src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
        className: "picture qr",
        alt: inside.length > MOST_SPOKEN ? `${inside.slice(0, MOST_SPOKEN)}…` : inside,
      });
    const parts = [
      { label: { en: "PNG", es: "PNG" }, value: `${side} × ${side} px`, blob, file: "qr.png", preview },
      {
        label: { en: "SVG, for any size", es: "SVG, para cualquier tamaño" },
        value: svg,
        show: `${svg.slice(0, 200)}…`,
        file: "qr.svg",
      },
    ];
    if (values.type !== "text") {
      parts.push({ label: { en: "What it says", es: "Lo que dice" }, value: inside.replace(/\r\n/g, "\n") });
    }
    return parts;
  },
};
