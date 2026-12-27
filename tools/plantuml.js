import { fail } from "./fail.js";
import { runnerInWorker } from "./in-worker.js";
import { writeCodeBlock } from "./markdown-escape.js";
import { listLosses, writeLosses } from "./plantuml-losses.js";
import { explainReason } from "./plantuml-reasons.js";

// Exported so that the offline copy, which follows imports and exports, includes the file.
export const WORKER = "./plantuml-worker.js";
const LIMIT = 300000;

const KINDS = {
  sequence: { en: "sequence diagram", es: "diagrama de secuencia" },
  class: { en: "class diagram", es: "diagrama de clases" },
  component: { en: "component diagram", es: "diagrama de componentes" },
  state: { en: "state diagram", es: "diagrama de estados" },
  activity: { en: "activity diagram", es: "diagrama de actividad" },
  mindmap: { en: "mind map", es: "mapa mental" },
  wbs: { en: "work breakdown", es: "desglose del trabajo" },
};

// Most diagrams take much less than a second, but tens of thousands of lines, or many macros, can take several.
const convertInWorker = runnerInWorker(WORKER, {
  milliseconds: 5000,
  tooSlow: fail(
    "Stopped after 5 seconds. There is too much text, or a line is too long: try it in parts.",
    "Detenido a los 5 segundos. Hay demasiado texto, o una línea es demasiado larga: prueba por partes.",
  ),
  notStarted: fail(
    "The converter could not start. Reload the page.",
    "No se pudo iniciar el conversor. Recarga la página.",
  ),
});

async function convertHere(text) {
  const { convert } = await import("./vendor/puml2mermaid/convert.js");
  return convert(text);
}

function failure(problem) {
  const { en, es } = explainReason(problem);
  return fail(`${en}.`, `${es}.`);
}

function writeMarkdown(diagrams) {
  const [{ kind }] = diagrams;
  const count = diagrams.length;
  const label =
    count > 1
      ? { en: `Markdown blocks: ${count} diagrams`, es: `Bloques Markdown: ${count} diagramas` }
      : { en: `Markdown block: ${KINDS[kind].en}`, es: `Bloque Markdown: ${KINDS[kind].es}` };
  const blocks = diagrams.map(({ mermaid }) => writeCodeBlock(mermaid, "mermaid"));
  return { label, value: blocks.join("\n\n"), file: "diagram.md" };
}

function writeMermaid({ kind, mermaid }) {
  const label = { en: `Mermaid: ${KINDS[kind].en}`, es: `Mermaid: ${KINDS[kind].es}` };
  return { label, value: mermaid, file: "diagram.mmd" };
}

// The list of losses goes under a text that can be long, so its name says that there is one.
function addLosses(result, losses, lang) {
  const count = losses.length;
  if (!count) {
    const label = { en: "What was lost", es: "Lo que se perdió" };
    return [result, { label, value: { en: "Nothing", es: "Nada" }[lang] }];
  }
  const { en, es } = result.label;
  return [
    { ...result, label: { en: `${en} (lost: ${count}, see below)`, es: `${es} (perdido: ${count}, ver abajo)` } },
    {
      label: { en: `What was lost: ${count}`, es: `Lo que se perdió: ${count}` },
      value: writeLosses(losses),
      file: "lost.txt",
    },
  ];
}

export default {
  name: { en: "PlantUML to Mermaid", es: "PlantUML a Mermaid" },
  about: {
    en: "Convert a diagram to Mermaid, which GitHub draws in any Markdown file, and see what is lost",
    es: "Convierte un diagrama a Mermaid, que GitHub dibuja en cualquier archivo Markdown, y mira qué se pierde",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "PlantUML", es: "PlantUML" },
      example: `@startuml
title Checkout
skinparam backgroundColor #EEEEEE
actor Customer
participant "Web shop" as Shop
participant "Payment service" as Pay

Customer -> Shop : pay the cart
Shop -> Pay ++ : charge 20 €
alt accepted
  Pay --> Shop : receipt
  Shop --> Customer : thank you
else rejected
  Pay --> Shop -- : reason
  Shop --> Customer : try another card
end
legend right
  Prices include tax
end legend
@enduml`,
    },
    {
      id: "shape",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: {
        plain: { en: "Only the diagram", es: "Solo el diagrama" },
        markdown: { en: "Markdown block, for GitHub", es: "Bloque Markdown, para GitHub" },
      },
    },
  ],

  async run({ text, shape }, lang = "en") {
    if (!text.trim()) throw fail("Paste a PlantUML diagram.", "Pega un diagrama de PlantUML.");
    if (text.length > LIMIT) {
      throw fail(
        "This text is too long: the limit is 300,000 characters.",
        "Este texto es demasiado largo: el límite son 300.000 caracteres.",
      );
    }
    const diagrams = await (typeof Worker === "undefined" ? convertHere(text) : convertInWorker(text));
    const converted = diagrams.filter(({ mermaid }) => mermaid);
    if (!converted.length) throw failure(diagrams[0].problem);
    // Two diagrams do not fit in one Mermaid text, so each one needs its block.
    const isPlain = shape === "plain" && converted.length === 1;
    const result = isPlain ? writeMermaid(converted[0]) : writeMarkdown(converted);
    return addLosses(result, listLosses(text, diagrams, lang), lang);
  },
};
