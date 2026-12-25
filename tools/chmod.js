import { fail } from "./fail.js";

const HELP = ["Type permissions such as 755, rwxr-xr-x or u=rwx,go=rx.", "Escribe permisos como 755, rwxr-xr-x o u=rwx,go=rx."];
const SHIFT = { u: 6, g: 3, o: 0 };
const BITS = { r: 4, w: 2, x: 1 };
const TEXT = {
  en: { u: "Owner", g: "Group", o: "Everyone else", r: "read", w: "write", x: "run or enter", none: "nothing", setuid: "setuid: runs as the owner of the file", setgid: "setgid: runs as the group; in a folder, new files get its group", sticky: "sticky: in a folder, only the owner of a file can delete it", open: "Anyone on the system can change it.", files: "New files", folders: "New folders" },
  es: { u: "Propietario", g: "Grupo", o: "Los demás", r: "leer", w: "escribir", x: "ejecutar o entrar", none: "nada", setuid: "setuid: se ejecuta como el propietario del archivo", setgid: "setgid: se ejecuta como el grupo; en una carpeta, los archivos nuevos heredan su grupo", sticky: "sticky: en una carpeta, solo el propietario de un archivo puede borrarlo", open: "Cualquiera en el sistema puede cambiarlo.", files: "Archivos nuevos", folders: "Carpetas nuevas" },
};

function parse(text) {
  const octal = /^(0o)?[0-7]{1,5}$/i.test(text) ? parseInt(text.replace(/^0o/i, ""), 8) : NaN;
  if (octal <= 0o7777) return octal;
  let mode = 0;
  // As ls -l writes it: an optional file type first, and an optional mark at the end.
  const listed = text.match(/^[-dlbcps]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])[.+@]?$/);
  if (listed) {
    listed.slice(1).forEach(([r, w, x], i) => {
      mode |= ((r === "r" ? 4 : 0) + (w === "w" ? 2 : 0) + (/[xst]/.test(x) ? 1 : 0)) << (6 - 3 * i);
      if (/[st]/i.test(x)) mode |= 0o4000 >> i;
    });
    return mode;
  }
  for (const clause of text.replace(/\s/g, "").split(",")) {
    const match = clause.match(/^([ugoa]*)=([rwxst]*)$/);
    if (!match) throw /^[ugoa]*[+-][rwxXst]+$/.test(clause) ? fail("With + or - the result depends on the current permissions. Use =, as in u=rwx,go=rx.", "Con + o - el resultado depende de los permisos actuales. Usa =, como en u=rwx,go=rx.") : fail(...HELP);
    const who = !match[1] || match[1].includes("a") ? "ugo" : match[1], letters = match[2];
    ["u", "g", "o"].forEach((w, i) => {
      if (!who.includes(w)) return;
      const special = 0o4000 >> i;
      mode &= ~((7 << SHIFT[w]) | special);
      for (const [letter, bit] of Object.entries(BITS)) if (letters.includes(letter)) mode |= bit << SHIFT[w];
      if (letters.includes("sst"[i])) mode |= special;
    });
  }
  return mode;
}

const digits = (mode) => mode.toString(8).padStart(3, "0");
const granted = (mode, who) => Object.keys(BITS).filter((letter) => (mode >> SHIFT[who]) & BITS[letter]);

export default {
  name: { en: "chmod permissions", es: "Permisos chmod" },
  about: { en: "Translate Unix file permissions between 755, rwxr-xr-x and words", es: "Traduce permisos de archivos Unix entre 755, rwxr-xr-x y palabras" },
  category: "security",
  fields: [{ id: "text", type: "text", label: { en: "Permissions", es: "Permisos" }, example: "755" }],
  run({ text }, lang) {
    const t = TEXT[lang], mode = parse(text.trim()), people = ["u", "g", "o"];
    const letters = people.map((who, i) => {
      const has = granted(mode, who), run = has.includes("x");
      const last = mode & (0o4000 >> i) ? (run ? "sst"[i] : "SST"[i]) : run ? "x" : "-";
      return (has.includes("r") ? "r" : "-") + (has.includes("w") ? "w" : "-") + last;
    }).join("");
    const clauses = people.map((who, i) => `${who}=${granted(mode, who).join("")}${mode & (0o4000 >> i) ? "sst"[i] : ""}`).join(",");
    const lines = people.map((who) => `${t[who]}: ${granted(mode, who).map((letter) => t[letter]).join(", ") || t.none}`);
    for (const [bit, name] of [[0o4000, "setuid"], [0o2000, "setgid"], [0o1000, "sticky"]]) if (mode & bit) lines.push(t[name]);
    // Shared folders such as /tmp are safe thanks to the sticky bit.
    if (mode & 0o002 && !(mode & 0o1000)) lines.push(t.open);
    return [
      { label: { en: "Number", es: "Número" }, value: digits(mode) },
      { label: { en: "Letters", es: "Letras" }, value: letters },
      { label: { en: "Meaning", es: "Significado" }, value: lines.join("\n") },
      { label: { en: "For chmod", es: "Para chmod" }, value: clauses },
      // Real umasks leave the owner alone: 022, 027, 077...
      ...(mode <= 0o077 ? [{ label: { en: "If it is a umask", es: "Si es una umask" }, value: `${t.files}: ${digits(0o666 & ~mode)}\n${t.folders}: ${digits(0o777 & ~mode)}` }] : []),
    ];
  },
};
