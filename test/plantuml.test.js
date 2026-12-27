import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { plantuml } from "../tools/index.js";
import help from "../tools/help.js";
import { explainReason } from "../tools/plantuml-reasons.js";

const run = (lines, { shape = "plain", lang = "en" } = {}) =>
  plantuml.run({ text: [lines].flat().join("\n"), shape }, lang);
const lost = async (lines, options) => (await run(lines, options))[1].value;

test("writes the Mermaid text of a diagram, alone or in a Markdown block", async () => {
  const lines = ["@startuml", "Ada -> Grace : hello", "@enduml"];
  const mermaid = "sequenceDiagram\n  participant Ada\n  participant Grace\n  Ada->>Grace: hello";
  const nothing = { label: { en: "What was lost", es: "Lo que se perdió" }, value: "Nothing" };
  assert.deepEqual(await run(lines), [
    {
      label: { en: "Mermaid: sequence diagram", es: "Mermaid: diagrama de secuencia" },
      value: mermaid,
      file: "diagram.mmd",
    },
    nothing,
  ]);
  assert.deepEqual(await run(lines, { shape: "markdown" }), [
    {
      label: { en: "Markdown block: sequence diagram", es: "Bloque Markdown: diagrama de secuencia" },
      value: `\`\`\`mermaid\n${mermaid}\n\`\`\``,
      file: "diagram.md",
    },
    nothing,
  ]);
});

test("names each kind of diagram", async () => {
  const kinds = {
    "Mermaid: class diagram": "class Book\nBook <|-- Novel",
    "Mermaid: component diagram": "[Shop] --> [Bank]",
    "Mermaid: state diagram": "[*] --> New\nNew --> [*]",
    "Mermaid: activity diagram": "start\n:Pay;\nstop",
    "Mermaid: mind map": "@startmindmap\n* Shop\n** Sell\n@endmindmap",
    "Mermaid: work breakdown": "@startwbs\n* Shop\n** Sell\n@endwbs",
  };
  for (const [label, text] of Object.entries(kinds)) assert.equal((await run(text))[0].label.en, label);
});

test("converts the old syntax of activity diagrams", async () => {
  const [{ label, value }] = await run('(*) --> "Open the door"');
  assert.equal(label.en, "Mermaid: activity diagram");
  assert.match(value, /^flowchart TB\n[^]*Open the door/);
});

test("says what is lost, with its line, and joins what only changes how it looks", async () => {
  const lines = ["@startuml", "skinparam shadowing false", "skin rose", "A -> B : hi", "legend", "x", "end legend"];
  assert.equal(
    await lost(lines),
    "Line 5: legend\nMermaid has no legend\n\nLines 2, 3\nColors, fonts and other styling are not kept",
  );
  assert.equal(
    await lost(lines, { lang: "es" }),
    "Línea 5: legend\nMermaid no tiene leyenda\n\nLíneas 2, 3\nLos colores, las letras y otros estilos no se conservan",
  );
  const labels = (await run(lines)).map(({ label }) => label.en);
  assert.deepEqual(labels, ["Mermaid: sequence diagram (lost: 2, see below)", "What was lost: 2"]);
});

test("never reads what a diagram includes, and says so", async () => {
  const includes = {
    "!include shared.puml": /^Line 1: !include shared\.puml\nOther files are not read, .* Paste its text/,
    "!include /etc/passwd": /^Line 1: .*\nOther files are not read/,
    "!include https://example.com/a.puml": /^Line 1: .*\nNothing is downloaded, .* Paste its text/,
    "!include <aws/common>": /^Line 1: .*\nThe library of PlantUML is not here/,
  };
  for (const [line, expected] of Object.entries(includes)) assert.match(await lost([line, "A -> B : hi"]), expected);
});

test("puts several diagrams in a block each, and says which one could not be converted", async () => {
  const text = ["@startuml", "A -> B", "@enduml", "@startgantt", "@endgantt", "@startuml", "[*] --> New", "@enduml"];
  const [blocks, losses] = await run(text);
  assert.equal(blocks.label.en, "Markdown blocks: 2 diagrams (lost: 1, see below)");
  assert.match(blocks.value, /^```mermaid\nsequenceDiagram\n[^`]+\n```\n\n```mermaid\nstateDiagram-v2\n[^`]+\n```$/);
  assert.equal(blocks.file, "diagram.md");
  assert.equal(losses.value, "Line 4: @startgantt\n@startgantt diagrams are not supported yet");
});

test("cuts long lines and long lists of losses", async () => {
  const wrong = Array.from({ length: 300 }, (_, i) => `legend ${"x".repeat(200)}${i}`);
  const messages = Array.from({ length: 400 }, () => "A -> B : hi");
  const lines = (await lost([...wrong, ...messages])).split("\n");
  assert.equal(lines[0], `Line 1: legend ${"x".repeat(113)}…`);
  assert.equal(lines.at(-1), "… +100");
});

test("explains why there is nothing to show", async () => {
  const wrong = {
    " ": /^Paste a PlantUML diagram\.$/,
    "@startuml\nDear Ada, this is only a letter\n@enduml":
      /^This is not a diagram that can be converted\. The kinds are sequence/,
    "@startuml\n@enduml": /^There is nothing to draw\.$/,
    "@startgantt\n[Paint] lasts 2 days\n@endgantt": /^@startgantt diagrams are not supported yet\.$/,
    [`@startuml\n${"package a {\n".repeat(501)}[b]\n${"}\n".repeat(501)}@enduml`]:
      /^It has more than 500 blocks inside each other\.$/,
    "!while 1\nA -> B\n!endwhile": /^Its macros make a text without end/,
    [`A -> B : ${"x".repeat(300000)}`]: /^This text is too long/,
  };
  for (const [text, message] of Object.entries(wrong)) await assert.rejects(run(text), { message });
});

test("says when a text is not PlantUML, and when it is already Mermaid", async () => {
  const wrong = {
    '"name": "shop",\n"private": true': {
      en: "This text is not recognized as PlantUML. If it is, write @startuml before it and @enduml after it.",
      es: "Este texto no se reconoce como PlantUML. Si lo es, escribe @startuml antes y @enduml después.",
    },
    "sequenceDiagram\n  A->>B: hi": {
      en: "This diagram is already in Mermaid.",
      es: "Este diagrama ya está en Mermaid.",
    },
  };
  for (const [source, text] of Object.entries(wrong)) await assert.rejects(run(source), { text });
});

test("the examples of the help lose nothing important", async () => {
  for (const { name, values } of help.plantuml.examples) assert.equal(await lost(values.text), "Nothing", name.en);
});

const FOLDER = new URL("../tools/vendor/puml2mermaid/", import.meta.url);
// reader.lose(line, 'it was not active') or problem: `@start${tag} diagrams are not supported yet`
const REASON = /\b(?:lose|loseAs|skipBlock|reason:|problem:)[^;\n]*?(?:'([^'\n]+ [^'\n]+)'|`([^`\n]+ [^`\n]+)`)/g;
// const NOT_UNDERSTOOD = 'not understood';
const NAMED_REASON = /const (?:NO|NOT|PREPROCESSOR|TOO)[A-Z_]* =\s+(?:'([A-Za-z]+ [^'\n]+)'|`([A-Za-z]+ [^`\n]+)`)/g;
// Of an !include: throw new Error('nothing is downloaded')
const NOT_INCLUDED = /throw new Error\('([^']+)'\)/g;

// All the reasons that are written in the code of puml2mermaid, with a word in place of each one of a diagram.
function reasonsInCode() {
  const code = readdirSync(FOLDER)
    .filter((name) => name.endsWith(".js"))
    .map((name) => readFileSync(new URL(name, FOLDER), "utf8"))
    .join("\n");
  const find = (pattern) => Array.from(code.matchAll(pattern), ([, text, template]) => text ?? template);
  const included = find(NOT_INCLUDED).map((reason) => `${reason}, so what it defines is missing`);
  const others = [...find(REASON), ...find(NAMED_REASON)].filter((reason) => !reason.includes("${error.message}"));
  return [...others, ...included].map((reason) => reason.replace(/\$\{.+?\}/g, "word"));
}

test("explains in Spanish every reason that puml2mermaid can give", () => {
  const reasons = reasonsInCode();
  assert.ok(reasons.length > 50, `${reasons.length} reasons found`);
  for (const reason of reasons) {
    const { en, es } = explainReason(reason);
    assert.notEqual(es, en, `Write it in tools/plantuml-reasons.js: ${reason}`);
  }
});

test("gives a reason that it does not know as it is", () => {
  assert.deepEqual(explainReason("a new reason"), { en: "A new reason", es: "A new reason" });
});
