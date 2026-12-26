import { fail } from "./fail.js";
import { safeHtml } from "./safe-html.js";

const LIMIT = 500000;

export default {
  name: { en: "Markdown preview", es: "Vista previa de Markdown" },
  about: {
    en: "See how a README or a note looks, and turn it into HTML",
    es: "Mira cómo queda un README o una nota y conviértelo en HTML",
  },
  category: "text",
  file: "document.html",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Markdown", es: "Markdown" },
      example:
        "# Shopping list\n\nFor **Sunday**, with [the recipe](https://example.com):\n\n- [x] Bread\n- [ ] " +
        'Tomatoes\n\n| Item | Price |\n| --- | ---: |\n| Bread | 1.20 |\n\n```sh\necho "Done"\n```',
    },
    {
      id: "breaks",
      type: "checkbox",
      label: {
        en: "Keep single line breaks, as in comments and chats",
        es: "Mantener los saltos de línea simples, como en comentarios y chats",
      },
    },
  ],

  async run({ text, breaks }, lang) {
    if (text.length > LIMIT) {
      throw fail(
        "This text is too long: the limit is 500,000 characters.",
        "Este texto es demasiado largo: el límite son 500.000 caracteres.",
      );
    }
    const { Marked } = await import("./vendor/marked/index.js");
    const html = new Marked({ gfm: true, breaks }).parse(text).trimEnd();
    const words = { image: { en: "Image", es: "Imagen" }[lang] };
    return [
      {
        label: { en: "HTML", es: "HTML" },
        value: html || { en: "(empty)", es: "(vacío)" }[lang],
        preview: () => safeHtml(html, words),
      },
    ];
  },
};
