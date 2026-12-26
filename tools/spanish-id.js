import { amount, distinct, howMany, pick } from "./random.js";
import { ENTITIES, cif, dni, nie } from "./spanish-ids.js";

const KINDS = {
  dni,
  nie,
  cif: () => cif("AB"),
  entity: () => cif(Object.keys(ENTITIES).filter((c) => !"AB".includes(c))),
};

export default {
  name: { en: "DNI, NIE and CIF generator", es: "Generar DNI, NIE y CIF" },
  about: {
    en: "Spanish ID numbers with the right letter, only to test software: one can match a real one by chance",
    es: "Números con la letra correcta, solo para probar programas: alguno puede coincidir por azar con uno real",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "kind",
      type: "select",
      label: { en: "Kind", es: "Tipo" },
      options: {
        dni: { en: "DNI: Spanish people", es: "DNI: personas españolas" },
        nie: { en: "NIE: foreign people", es: "NIE: personas extranjeras" },
        cif: { en: "CIF: companies (A and B)", es: "CIF: empresas (A y B)" },
        entity: {
          en: "CIF: associations, public bodies and other entities",
          es: "CIF: asociaciones, organismos públicos y otras entidades",
        },
        any: { en: "A mix of all", es: "Mezcla de todos" },
      },
    },
    howMany(1000, "1"),
  ],

  run({ kind, count }) {
    const create = Object.hasOwn(KINDS, kind) ? KINDS[kind] : () => pick(Object.values(KINDS))();
    return distinct(amount(count, 1000), create).join("\n");
  },
};
