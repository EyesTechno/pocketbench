import { fail } from "./fail.js";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const KSUID_START = 1400000000n; // In seconds. The others are in milliseconds.
const DISCORD_START = 1420070400000n;
const X_START = 1288834974657n;

const toIso = (milliseconds) => new Date(Number(milliseconds)).toISOString();

function toNumber(text, digits) {
  const base = BigInt(digits.length);
  return [...text].reduce((number, digit) => number * base + BigInt(digits.indexOf(digit)), 0n);
}

// Each kind: how to recognise it, and the dates it can hold.
const KINDS = [
  {
    name: "ULID",
    test: /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i,
    dates: (id) => [["ULID", toIso(toNumber(id.slice(0, 10).toUpperCase(), CROCKFORD))]],
  },
  {
    name: "MongoDB ObjectId",
    test: /^[\da-f]{24}$/i,
    dates: (id) => [["MongoDB ObjectId", toIso(parseInt(id.slice(0, 8), 16) * 1000)]],
  },
  // 20 bytes in base 62: the first four count seconds since 13 May 2014.
  {
    name: "KSUID",
    test: /^[0-9A-Za-z]{27}$/,
    dates: (id) => {
      const number = toNumber(id, BASE62);
      if (number >> 160n) return [];
      return [["KSUID", toIso(((number >> 128n) + KSUID_START) * 1000n)]];
    },
  },
  // Discord and X (Twitter) use the same format with a different starting date.
  {
    name: "Snowflake",
    test: /^\d{15,20}$/,
    dates: (id) => {
      const number = BigInt(id);
      if (number >> 63n) return [];
      const time = number >> 22n;
      return [
        ["Discord", toIso(time + DISCORD_START)],
        ["X (Twitter)", toIso(time + X_START)],
      ];
    },
  },
];

export default {
  name: { en: "Date inside an ID", es: "Fecha dentro de un ID" },
  about: {
    en: "When a ULID, MongoDB ObjectId, KSUID or Discord and X ID was created",
    es: "Cuándo se creó un ULID, un ObjectId de MongoDB, un KSUID o un ID de Discord y X",
  },
  category: "time",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "ID", es: "ID" },
      example: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
    },
  ],

  run({ text }) {
    const id = text
      .trim()
      .replace(/^ObjectId\(["'](.*)["']\)$/, "$1")
      .replace(/^["'](.*)["'],?$/, "$1")
      // https://x.com/user/status/1234567890123456789?s=20
      .replace(/^https?:\/\/\S+\/status(?:es)?\/(\d+)\S*$/, "$1");
    if (/^[\da-f]{8}-/i.test(id)) {
      throw fail("This looks like a UUID: use the UUID inspector.", "Esto parece un UUID: usa Inspeccionar UUID.");
    }
    const found = KINDS.filter((kind) => kind.test.test(id)).flatMap((kind) => kind.dates(id));
    if (!found.length) {
      throw fail(
        "This is not a ULID, ObjectId, KSUID or Snowflake ID.",
        "Esto no es un ULID, ObjectId, KSUID ni un ID de tipo Snowflake.",
      );
    }
    return found.map(([name, date]) => ({
      label: { en: `${name}: date (UTC)`, es: `${name}: fecha (UTC)` },
      value: date,
    }));
  },
};
