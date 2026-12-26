// The page of unbinary, https://github.com/EyesTechno/unbinary, which is on the same site. page/guest.js shows it.
const page = { en: "../unbinary/?embed&lang=en", es: "../unbinary/?embed&lang=es" };

export default {
  name: { en: "Compare documents", es: "Comparar documentos" },
  about: {
    en: "See what changed between two Word, Excel, PowerPoint, OpenDocument, PDF or SQLite files, without an upload",
    es: "Mira qué cambió entre dos archivos de Word, Excel, PowerPoint, OpenDocument, PDF o SQLite, sin subirlos",
  },
  category: "images",
  page,
  fields: [],
  // Its own address, for a link.
  run: (_, lang) => `https://eyestechno.github.io/unbinary/${lang === "es" ? "es/" : ""}`,
};
