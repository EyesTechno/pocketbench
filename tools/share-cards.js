// Draws how a page looks when someone shares it: with a large image, as most networks do, and with a small one.
import { element } from "./element.js";

const NAMES = {
  large: { en: "With a large image, as in most networks", es: "Con la imagen grande, como en la mayoría de redes" },
  small: { en: "With a small image, as in many chats", es: "Con la imagen pequeña, como en muchos chats" },
};
const NO_IMAGE = { en: "No image", es: "Sin imagen" };

const siteOf = (url) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "");
const fileOf = (address) => address.split(/[?#]/)[0].split("/").at(-1);

function drawImage({ image, alt }, address, lang) {
  if (address) return element("img", { src: address, alt: alt || "" });
  // This page cannot ask any site for an image, so it shows its name.
  return element("div", { className: "absent", textContent: image ? fileOf(image) || image : NO_IMAGE[lang] });
}

function drawCard(kind, page, address, lang) {
  const texts = element(
    "div",
    { className: "texts" },
    element("span", { textContent: siteOf(page.url) }),
    element("strong", { textContent: page.title }),
    element("p", { textContent: page.description }),
  );
  const card = element("div", { className: `card ${kind}` }, drawImage(page, address, lang), texts);
  return element("figure", {}, element("figcaption", { textContent: NAMES[kind][lang] }), card);
}

// `picture` is the file of the image, if there is one.
export function drawCards(page, picture, lang) {
  const address = picture && URL.createObjectURL(picture);
  const cards = element(
    "div",
    { className: "cards" },
    ...["large", "small"].map((kind) => drawCard(kind, page, address, lang)),
  );
  if (address) {
    const images = Array.from(cards.querySelectorAll("img"), (image) => image.decode().catch(() => {}));
    Promise.all(images).then(() => URL.revokeObjectURL(address));
  }
  return cards;
}
