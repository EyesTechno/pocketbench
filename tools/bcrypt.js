import { bcrypt, decode, encode, MOST_BYTES, SALT_BYTES } from "./bcrypt-hash.js";
import { utf8 } from "./bytes.js";
import { fail } from "./fail.js";

const LEAST_COST = 4;
const MOST_COST = 15; // Each step takes twice as long, and this one is some seconds.
const HASH = /^\$2[aby]?\$(\d\d)\$([./\dA-Za-z]{22})([./\dA-Za-z]{31})$/;

let lastRun = 0;

const writeCost = (cost) => String(cost).padStart(2, "0");

async function create({ password, cost, user }, isStale) {
  const bytes = utf8(password);
  if (bytes.length > MOST_BYTES) {
    throw fail(
      `bcrypt only reads the first ${MOST_BYTES} bytes, and this password has ${bytes.length}. Use a shorter one.`,
      `bcrypt solo lee los primeros ${MOST_BYTES} bytes, y esta contraseña tiene ${bytes.length}. Usa una más corta.`,
    );
  }
  if (user.includes(":")) throw fail("The user cannot have a colon.", "El usuario no puede llevar dos puntos.");
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const rest = `${writeCost(cost)}$${encode(salt)}${await bcrypt(bytes, salt, cost, isStale)}`;
  const results = [{ label: { en: "Hash", es: "Hash" }, value: `$2b$${rest}` }];
  if (user) {
    // The same hash, with the letter that Apache asks for.
    const label = { en: "Line for .htpasswd", es: "Línea para .htpasswd" };
    results.push({ label, value: `${user}:$2y$${rest}` });
  }
  return results;
}

function readHash(text) {
  const [, cost, salt, hash] = HASH.exec(text.trim().replace(/^[^:$]*:/, "")) ?? [];
  if (!text.trim()) {
    throw fail("Paste the hash to compare with the password.", "Pega el hash que quieres comparar con la contraseña.");
  }
  if (!hash) {
    throw fail(
      "This is not a bcrypt hash. It starts with $2a$, $2b$ or $2y$ and has 60 characters.",
      "Esto no es un hash bcrypt. Empieza por $2a$, $2b$ o $2y$ y tiene 60 caracteres.",
    );
  }
  if (Number(cost) < LEAST_COST || Number(cost) > MOST_COST) {
    throw fail(
      `Its cost is ${Number(cost)}, and here it can be from ${LEAST_COST} to ${MOST_COST}.`,
      `Su coste es ${Number(cost)}, y aquí puede ser de ${LEAST_COST} a ${MOST_COST}.`,
    );
  }
  return { cost: Number(cost), salt: decode(salt, SALT_BYTES), hash };
}

async function check({ password, hash: text }, lang, isStale) {
  const { cost, salt, hash } = readHash(text);
  const bytes = utf8(password);
  const isRight = (await bcrypt(bytes, salt, cost, isStale)) === hash;
  const answer = isRight
    ? { en: "Yes, it is this password.", es: "Sí, es esta contraseña." }
    : { en: "No, it is another password.", es: "No, es otra contraseña." };
  const results = [
    { label: { en: "Does it match?", es: "¿Coincide?" }, value: answer[lang] },
    { label: { en: "Cost", es: "Coste" }, value: String(cost) },
  ];
  if (bytes.length > MOST_BYTES) {
    const value = {
      en: `Only the first ${MOST_BYTES} bytes of the password count.`,
      es: `Solo cuentan los primeros ${MOST_BYTES} bytes de la contraseña.`,
    }[lang];
    results.push({ label: { en: "Keep in mind", es: "Ten en cuenta" }, value });
  }
  return results;
}

const isCreating = ({ action }) => action === "create";

export default {
  name: { en: "Bcrypt hash", es: "Hash bcrypt" },
  about: {
    en: "Create the bcrypt hash of a password, also for .htpasswd, or check one",
    es: "Crea el hash bcrypt de una contraseña, también para .htpasswd, o comprueba uno",
  },
  category: "security",
  fields: [
    {
      id: "action",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: {
        create: { en: "Create a hash", es: "Crear un hash" },
        check: { en: "Check a hash", es: "Comprobar un hash" },
      },
    },
    {
      id: "password",
      type: "text",
      label: { en: "Password", es: "Contraseña" },
      example: "correct horse battery staple",
    },
    {
      id: "cost",
      type: "number",
      when: isCreating,
      label: { en: "Cost: each step takes twice as long", es: "Coste: cada paso tarda el doble" },
      value: "10",
      min: LEAST_COST,
      max: MOST_COST,
      step: 1,
    },
    {
      id: "user",
      type: "text",
      when: isCreating,
      label: { en: "User, for .htpasswd (optional)", es: "Usuario, para .htpasswd (opcional)" },
    },
    {
      id: "hash",
      type: "text",
      when: ({ action }) => action === "check",
      label: { en: "Hash", es: "Hash" },
      example: "$2b$10$1hxmabQBYOyfuInyLmEDb.1qLE/bjwBOAjyAiOFKYRX34LBra42Ma",
    },
  ],

  async run(values, lang) {
    lastRun++;
    const thisRun = lastRun;
    const isStale = () => thisRun !== lastRun;
    if (!values.password) throw fail("Write a password.", "Escribe una contraseña.");
    if (isCreating(values)) return create({ ...values, cost: Number(values.cost) }, isStale);
    return check(values, lang, isStale);
  },
};
