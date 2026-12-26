function count(segments, isCounted = () => true) {
  let total = 0;
  for (const segment of segments) if (isCounted(segment)) total++;
  return total;
}

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const words = new Intl.Segmenter(undefined, { granularity: "word" });

export default {
  name: { en: "Text counter", es: "Contar texto" },
  about: {
    en: "Count characters, words, lines and bytes",
    es: "Cuenta caracteres, palabras, líneas y bytes",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Text", es: "Texto" },
      example: "¡Hola, familia! 👨‍👩‍👧\nHow are you?",
    },
  ],

  run({ text }) {
    const row = (en, es, total) => ({ label: { en, es }, value: String(total) });
    return [
      row("Characters, as you see them", "Caracteres, tal como se ven", count(letters.segment(text))),
      row(
        "Words",
        "Palabras",
        count(words.segment(text), (segment) => segment.isWordLike),
      ),
      row("Lines", "Líneas", text ? text.split(/\r\n|\r|\n/).length : 0),
      row("Bytes in UTF-8", "Bytes en UTF-8", new TextEncoder().encode(text).length),
      row("Code points (length in Python)", "Puntos de código (longitud en Python)", count(text)),
      row(
        "UTF-16 units (length in JavaScript and Java)",
        "Unidades UTF-16 (longitud en JavaScript y Java)",
        text.length,
      ),
    ];
  },
};
