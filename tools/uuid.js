import { fail } from "./fail.js";
import { toHex } from "./bytes.js";

function create(version, now) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  if (version === 7) for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 256 ** (5 - i)) % 256;
  bytes[6] = (bytes[6] & 0x0f) | (version << 4);
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return toHex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

export default {
  name: { en: "UUID generator", es: "Generar UUID" },
  about: {
    en: "Create random (v4) or time-ordered (v7) UUIDs",
    es: "Crea UUID aleatorios (v4) u ordenados por fecha (v7)",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "version",
      type: "select",
      label: { en: "Version", es: "Versión" },
      options: {
        4: { en: "4: random", es: "4: aleatorio" },
        7: {
          en: "7: starts with the date, sorts well in databases",
          es: "7: empieza por la fecha, se ordena bien en bases de datos",
        },
      },
    },
    {
      id: "count",
      type: "number",
      label: { en: "How many", es: "Cuántos" },
      value: "1",
      min: 1,
      max: 1000,
      step: 1,
    },
  ],

  run({ version, count }) {
    const total = Number(count);
    if (!Number.isInteger(total) || total < 1 || total > 1000) {
      throw fail("Choose from 1 to 1000.", "Elige entre 1 y 1000.");
    }
    const now = Date.now();
    const list = Array.from({ length: total }, () => create(Number(version), now));
    // Those made in the same millisecond differ only in their random part, so sorting keeps v7 in order.
    return (version === "7" ? list.sort() : list).join("\n");
  },
};
