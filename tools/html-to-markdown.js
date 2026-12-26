import { fail } from "./fail.js";

const LIMIT = 2e6;

export default {
  name: { en: "HTML to Markdown", es: "HTML a Markdown" },
  about: {
    en: "Paste the code of a page, or a part of it copied from the browser, and get it in Markdown",
    es: "Pega el código de una página, o una parte copiada del navegador, y tenla en Markdown",
  },
  category: "text",
  file: "document.md",
  fields: [
    {
      id: "text",
      type: "textarea",
      rich: true,
      label: { en: "HTML, or text with its format", es: "HTML, o texto con su formato" },
      example:
        '<h2>Shopping list</h2>\n<p>For <b>Sunday</b>, with <a href="https://example.com">the recipe</a>:</p>\n' +
        "<ul><li>Bread</li><li>Tomatoes<ul><li>Two of each kind</li></ul></li></ul>\n" +
        '<table><tr><th>Item</th><th align="right">Price</th></tr><tr><td>Bread</td><td>1.20</td></tr></table>',
    },
  ],

  async run({ text }) {
    if (text.length > LIMIT) {
      throw fail(
        "This text is too long: the limit is 2,000,000 characters.",
        "Este texto es demasiado largo: el límite son 2.000.000 de caracteres.",
      );
    }
    const [{ readHtml }, { writeBlocks }] = await Promise.all([
      import("./html-blocks.js"),
      import("./markdown-blocks.js"),
    ]);
    const markdown = writeBlocks(readHtml(text));
    if (!markdown) {
      throw fail(
        "There is no text to convert here. Paste some HTML, such as <p>Hello</p>.",
        "Aquí no hay texto que convertir. Pega algo de HTML, como <p>Hola</p>.",
      );
    }
    return markdown;
  },
};
