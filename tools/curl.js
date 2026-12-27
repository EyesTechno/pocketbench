import { writeCode } from "./curl-code.js";
import { completeRequest } from "./curl-complete.js";
import { readOptions, readWords } from "./curl-options.js";
import { readRequest } from "./curl-request.js";
import { fail } from "./fail.js";

export default {
  name: { en: "curl to fetch", es: "curl a fetch" },
  about: {
    en: "Turn a curl command into JavaScript code with fetch",
    es: "Convierte una orden de curl en código JavaScript con fetch",
  },
  category: "web",
  file: "request.js",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "curl command", es: "Orden de curl" },
      example:
        "curl https://api.example.com/items \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\": \"Ada\"}'",
    },
  ],

  run({ text }, lang = "en") {
    const { words, variables } = readWords(text);
    if (words.shift() !== "curl") {
      throw fail("The command has to start with curl.", "La orden tiene que empezar por curl.");
    }
    const request = readRequest(readOptions(words), variables);
    completeRequest(request);
    return writeCode(request, lang);
  },
};
