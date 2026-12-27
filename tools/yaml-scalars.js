// What a YAML text without quotes means in the core schema of YAML 1.2, where no and yes are text and not booleans.
import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";

const NULL = /^(?:|~|null|Null|NULL)$/;
const TRUE = /^(?:true|True|TRUE)$/;
const FALSE = /^(?:false|False|FALSE)$/;
const OTHER_BASE = /^0o[0-7]+$|^0x[\da-f]+$/i;
const NUMBER = /^[-+]?(?:\.\d+|\d+(?:\.\d*)?)(?:e[-+]?\d+)?$/i;
const NOT_IN_JSON = /^(?:[-+]?\.inf|\.nan)$/i;

// JSON does not take "+1", "007", ".5" nor "1."
const toJsonNumber = (text) =>
  text
    .replace(/^\+/, "")
    .replace(/^(-?)0+(?=\d)/, "$1")
    .replace(/^(-?)\./, "$10.")
    .replace(/\.(?!\d)/, "");

function resolve(text) {
  if (NULL.test(text)) return null;
  if (TRUE.test(text)) return true;
  if (FALSE.test(text)) return false;
  if (OTHER_BASE.test(text)) return parseJson(String(BigInt(text)));
  if (NUMBER.test(text)) return parseJson(toJsonNumber(text));
  if (NOT_IN_JSON.test(text)) {
    throw fail(`JSON has no way to write ${text}.`, `JSON no tiene forma de escribir ${text}.`);
  }
  return text;
}

export const resolveTagged = (text, tag) => (tag === "!!str" ? text : resolve(text));
