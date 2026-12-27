import { parseToml } from "./toml-parse.js";

export default {
  name: { en: "TOML to JSON", es: "TOML a JSON" },
  about: {
    en: "Check a TOML file and read it as JSON",
    es: "Comprueba un archivo TOML y léelo como JSON",
  },
  category: "data",
  file: "data.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "TOML", es: "TOML" },
      example:
        '[package]\nname = "tool"\nreleased = 2026-01-31\n\n[dependencies]\nserde = { version = "1.0", ' +
        'features = ["derive"] }\n\n[[bin]]\nname = "main"',
    },
  ],

  run: ({ text }) => JSON.stringify(parseToml(text), null, 2),
};
