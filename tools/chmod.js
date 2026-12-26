import { fail } from "./fail.js";

const BITS = { r: 4, w: 2, x: 1 };

// The owner, the group and the others: where their three bits go, and their special bit with its name and its letter.
const PEOPLE = [
  { who: "u", shift: 6, special: 0o4000, name: "setuid", letter: "s" },
  { who: "g", shift: 3, special: 0o2000, name: "setgid", letter: "s" },
  { who: "o", shift: 0, special: 0o1000, name: "sticky", letter: "t" },
];

const STICKY = 0o1000;
const ANYONE_WRITES = 0o002;

const TEXT = {
  en: {
    u: "Owner",
    g: "Group",
    o: "Everyone else",
    r: "read",
    w: "write",
    x: "run or enter",
    none: "nothing",
    setuid: "setuid: runs as the owner of the file",
    setgid: "setgid: runs as the group; in a folder, new files get its group",
    sticky: "sticky: in a folder, only the owner of a file can delete it",
    open: "Anyone on the system can change it.",
    files: "New files",
    folders: "New folders",
  },
  es: {
    u: "Propietario",
    g: "Grupo",
    o: "Los demás",
    r: "leer",
    w: "escribir",
    x: "ejecutar o entrar",
    none: "nada",
    setuid: "setuid: se ejecuta como el propietario del archivo",
    setgid: "setgid: se ejecuta como el grupo; en una carpeta, los archivos nuevos heredan su grupo",
    sticky: "sticky: en una carpeta, solo el propietario de un archivo puede borrarlo",
    open: "Cualquiera en el sistema puede cambiarlo.",
    files: "Archivos nuevos",
    folders: "Carpetas nuevas",
  },
};

// As ls -l writes it: an optional file type first, and an optional mark at the end.
const LISTED = /^[-dlbcps]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])[.+@]?$/;

// Reads "rwx", "r-s"... A small s or t also means x.
function readLetters([read, write, run], { shift, special }) {
  const bits = (read === "r" ? BITS.r : 0) | (write === "w" ? BITS.w : 0) | (/[xst]/.test(run) ? BITS.x : 0);
  return (bits << shift) | (/[st]/i.test(run) ? special : 0);
}

// Changes the mode as a clause such as go=rx says.
function applyClause(mode, clause) {
  const [match, who, letters] = clause.match(/^([ugoa]*)=([rwxst]*)$/) || [];
  if (match === undefined) {
    if (/^[ugoa]*[+-][rwxXst]+$/.test(clause)) {
      throw fail(
        "With + or - the result depends on the current permissions. Use =, as in u=rwx,go=rx.",
        "Con + o - el resultado depende de los permisos actuales. Usa =, como en u=rwx,go=rx.",
      );
    }
    throw fail(
      "Type permissions such as 755, rwxr-xr-x or u=rwx,go=rx.",
      "Escribe permisos como 755, rwxr-xr-x o u=rwx,go=rx.",
    );
  }
  const isAll = !who || who.includes("a");
  let changed = mode;
  for (const person of PEOPLE.filter((one) => isAll || who.includes(one.who))) {
    changed &= ~((0o7 << person.shift) | person.special);
    for (const [letter, bit] of Object.entries(BITS)) if (letters.includes(letter)) changed |= bit << person.shift;
    if (letters.includes(person.letter)) changed |= person.special;
  }
  return changed;
}

// The permissions of "sudo chmod -R 755 folder" and of a line of ls -l, or the text as it is.
function findPermissions(text) {
  const command = /^(?:\$ )?(?:sudo )?chmod\s+(?:-\w+\s+|--\w+\s+)*(\S+)/.exec(text);
  const [first] = text.split(/\s/);
  if (command) return command[1];
  return LISTED.test(first) ? first : text;
}

function parse(text) {
  const octal = /^(0o)?[0-7]{1,5}$/i.test(text) ? parseInt(text.replace(/^0o/i, ""), 8) : NaN;
  if (octal <= 0o7777) return octal;
  const listed = text.match(LISTED);
  if (listed) return PEOPLE.reduce((mode, person, i) => mode | readLetters(listed[i + 1], person), 0);
  return text.replace(/\s/g, "").split(",").reduce(applyClause, 0);
}

const writeNumber = (mode) => mode.toString(8).padStart(3, "0");
const grantedTo = (mode, { shift }) => Object.keys(BITS).filter((letter) => (mode >> shift) & BITS[letter]);

// The three letters of a person, as ls -l writes them.
function writeLetters(mode, person) {
  const granted = grantedTo(mode, person);
  let run = granted.includes("x") ? "x" : "-";
  if (mode & person.special) run = run === "x" ? person.letter : person.letter.toUpperCase();
  return (granted.includes("r") ? "r" : "-") + (granted.includes("w") ? "w" : "-") + run;
}

function writeClause(mode, person) {
  return `${person.who}=${grantedTo(mode, person).join("")}${mode & person.special ? person.letter : ""}`;
}

function describe(mode, words) {
  const lines = PEOPLE.map((person) => {
    const actions = grantedTo(mode, person).map((letter) => words[letter]);
    return `${words[person.who]}: ${actions.join(", ") || words.none}`;
  });
  for (const { special, name } of PEOPLE) if (mode & special) lines.push(words[name]);
  // Shared folders such as /tmp are safe thanks to the sticky bit.
  if (mode & ANYONE_WRITES && !(mode & STICKY)) lines.push(words.open);
  return lines.join("\n");
}

export default {
  name: { en: "chmod permissions", es: "Permisos chmod" },
  about: {
    en: "Translate Unix file permissions between 755, rwxr-xr-x and words",
    es: "Traduce permisos de archivos Unix entre 755, rwxr-xr-x y palabras",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Permissions", es: "Permisos" },
      example: "755",
    },
  ],

  run({ text }, lang) {
    const words = TEXT[lang];
    const mode = parse(findPermissions(text.trim()));
    const results = [
      { label: { en: "Number", es: "Número" }, value: writeNumber(mode) },
      {
        label: { en: "Letters", es: "Letras" },
        value: PEOPLE.map((person) => writeLetters(mode, person)).join(""),
      },
      { label: { en: "Meaning", es: "Significado" }, value: describe(mode, words) },
      {
        label: { en: "For chmod", es: "Para chmod" },
        value: PEOPLE.map((person) => writeClause(mode, person)).join(","),
      },
    ];
    // Real umasks leave the owner alone: 022, 027, 077...
    if (mode <= 0o077) {
      const files = writeNumber(0o666 & ~mode);
      const folders = writeNumber(0o777 & ~mode);
      results.push({
        label: { en: "If it is a umask", es: "Si es una umask" },
        value: `${words.files}: ${files}\n${words.folders}: ${folders}`,
      });
    }
    return results;
  },
};
