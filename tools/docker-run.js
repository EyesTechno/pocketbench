import { fail } from "./fail.js";

export default {
  name: { en: "docker run to Compose", es: "docker run a Compose" },
  about: {
    en: "Turn docker run commands into a compose.yaml file",
    es: "Convierte órdenes docker run en un archivo compose.yaml",
  },
  category: "web",
  file: "compose.yaml",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "docker run commands", es: "Órdenes docker run" },
      example:
        "docker run -d --name web \\\n  -p 8080:80 \\\n  -v ./site:/usr/share/nginx/html:ro \\\n" +
        "  -v logs:/var/log/nginx \\\n  -e TZ=Europe/Madrid \\\n  --restart unless-stopped \\\n  nginx:1.29",
    },
  ],

  async run({ text }, lang = "en") {
    if (!text.trim()) throw fail("Paste a docker run command.", "Pega una orden docker run.");
    const { toCompose } = await import("./docker-compose.js");
    return toCompose(text, lang);
  },
};
