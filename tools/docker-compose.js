// Turns docker run commands into a compose.yaml.
import { fail } from "./fail.js";
import { takeOptions } from "./docker-options.js";
import { NOTES, SERVICE } from "./docker-service.js";
import { splitCommands } from "./shell-words.js";
import { writeYaml } from "./yaml-write.js";

// Compose has variables too, and $$ is a $ that is not one.
const literal = (text) => text.replaceAll("$", "$$$$");

function readVariable(text) {
  if (/^(\$\(\s*pwd\s*\)|`\s*pwd\s*`|\$PWD|\$\{PWD\})$/.test(text)) return "${PWD}";
  if (/^\$[A-Za-z_]\w*$/.test(text)) return `\${${text.slice(1)}}`;
  if (/^\$\{[A-Za-z_]\w*(:?[-?+][^${}]*)?\}$/.test(text)) return text;
  throw fail(
    `The shell changes ${text} for something else, and Compose cannot. Write its value.`,
    `La terminal cambia ${text} por otra cosa, y Compose no puede. Escribe su valor.`,
  );
}

function readCommands(text) {
  const clean = text
    // Windows uses ^ or ` at the end of a line that goes on, and a space after the \ is a mistake when copying.
    .replace(/(^|\s)[\\^`][ \t]*(?=\r?\n)/g, "$1\\")
    .replace(/%cd%/gi, "${PWD}")
    // A \ in a path of Windows would be lost, and Docker also takes a /.
    .replace(/(?:-v|--volume|source=|src=)[ =]?["']?[A-Za-z]:\\[^\s"']*/g, (path) => path.replaceAll("\\", "/"))
    .replace(/^[ \t]*\$[ \t]+/gm, "");
  return splitCommands(clean, {
    name: "docker",
    endsAt: /(?:(?:^|(?<=\s))#.*|\r?\n|;|&&)+/y,
    onVariable: readVariable,
    literal,
  });
}

// What is left after "docker run", or after "docker network create" with the kind of thing that it makes.
function readStart(words) {
  const rest = words[0] === "sudo" ? words.slice(1) : [...words];
  const start = /^docker (?:(?:container )?run|(network|volume) create|pull)(?= |$)/.exec(rest.slice(0, 3).join(" "));
  if (!start) {
    const shown = words.slice(0, 2).join(" ");
    throw fail(
      `Each line has to start with docker run, and this one starts with "${shown}". ` +
        "A line that goes on in the next one ends with \\.",
      `Cada línea tiene que empezar por docker run, y esta empieza por «${shown}». ` +
        "Una línea que sigue en la siguiente termina en \\.",
    );
  }
  rest.splice(0, start[0].split(" ").length);
  return { rest, kind: start[1] ?? (start[0].endsWith("pull") ? "pull" : "run") };
}

// docker network create NAME or docker volume create NAME: then Compose makes it.
function addCreated(file, kind, rest) {
  let driver;
  const words = [...rest];
  const [, given] = /^(?:-d|--driver)(?:=(.+))?$/.exec(words[0] ?? "") ?? [];
  if (/^(-d|--driver)/.test(words[0])) {
    words.shift();
    driver = given ?? words.shift();
  }
  const [name] = words;
  if (words.length !== 1 || name.startsWith("-")) {
    throw fail(
      `In docker ${kind} create, this tool only reads the name and --driver.`,
      `En docker ${kind} create, esta herramienta solo lee el nombre y --driver.`,
    );
  }
  file[`${kind}s`][name] = { name, ...(driver && { driver }) };
}

// "ghcr.io/me/My App:2" is my-app.
function nameService({ container_name: container, image }, taken) {
  const [last] = image.replace(/@.*$/, "").split("/").at(-1).split(":");
  const base =
    (container ?? last)
      .toLowerCase()
      .replace(/[^a-z\d._-]+/g, "")
      .replace(/^[^a-z\d]+/, "") || "app";
  let name = base;
  for (let i = 2; Object.hasOwn(taken, name); i++) name = `${base}-${i}`;
  return name;
}

// The network goes first, because other options are for it.
const inOrder = (options) => [
  ...options.filter(([name]) => name === "network"),
  ...options.filter(([name]) => name !== "network"),
];

// What Docker does without the option. Only --sig-proxy is on by itself.
const isUsual = (name, value) => value === (name === "sig-proxy");

function readService(rest, file, notes) {
  const options = takeOptions(rest);
  if (options.some(([name]) => name === "help")) throw fail("--help only shows help.", "--help solo muestra la ayuda.");
  const [image, ...command] = rest;
  if (!image) throw fail("The name of the image is missing.", "Falta el nombre de la imagen.");
  const service = { image };
  for (const [name, value] of inOrder(options)) {
    if (isUsual(name, value)) continue;
    if (Object.hasOwn(NOTES, name)) notes.add(NOTES[name]);
    if (Object.hasOwn(SERVICE, name)) SERVICE[name]({ service, file }, value, name);
  }
  if (command.length) service.command = command;
  return service;
}

// What refers to a container of the same file goes to its service.
function connect(services) {
  const byContainer = new Map();
  for (const [name, { container_name: container }] of Object.entries(services)) {
    if (container) byContainer.set(container, name);
  }
  const toService = (text) => {
    const [, container, more] = /^container:([^:]+)(.*)$/.exec(text) ?? [];
    const name = byContainer.get(container);
    return !name ? text : [name, more];
  };
  for (const service of Object.values(services)) {
    for (const key of ["network_mode", "ipc", "pid"]) {
      const mode = toService(service[key] ?? "");
      if (Array.isArray(mode)) service[key] = `service:${mode[0]}`;
    }
    if (service.volumes_from) {
      service.volumes_from = service.volumes_from.map((text) => [toService(text)].flat().join(""));
    }
    const links = service.external_links ?? [];
    const isInside = (link) => byContainer.has(link.split(":")[0]);
    // Inside a file, a link needs the name of the service, and keeps the old name as another one.
    const inside = links.filter(isInside).map((link) => {
      const [container, alias = container] = link.split(":");
      return `${byContainer.get(container)}:${alias}`;
    });
    const outside = links.filter((link) => !isInside(link));
    delete service.external_links;
    if (inside.length) service.links = inside;
    if (outside.length) service.external_links = outside;
  }
}

const withoutEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => hasKeys(value)));
const hasKeys = (value) => Object.keys(value).length > 0;

// A network without options is an item of a list, and not a key with nothing.
function shortenNetworks(service) {
  if (service.networks && !Object.values(service.networks).some(hasKeys)) {
    service.networks = Object.keys(service.networks);
  }
}

export function toCompose(text, lang) {
  const file = { services: {}, networks: {}, volumes: {} };
  const notes = new Set();
  for (const words of readCommands(text)) {
    const { rest, kind } = readStart(words);
    if (kind === "run") {
      const service = readService(rest, file, notes);
      file.services[nameService(service, file.services)] = service;
    } else if (kind !== "pull") {
      addCreated(file, kind, rest);
    }
  }
  if (!hasKeys(file.services)) {
    throw fail("There is no docker run command here.", "Aquí no hay ninguna orden docker run.");
  }
  connect(file.services);
  Object.values(file.services).forEach(shortenNetworks);
  const comments = Array.from(notes, (note) => `# ${note[lang]}\n`).join("");
  return `${comments}${writeYaml(withoutEmpty(file))}\n`;
}
