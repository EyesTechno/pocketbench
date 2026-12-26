import { fail } from "./fail.js";
import { matchRegex } from "./regex-match.js";

// Exported so that the offline copy, which follows imports and exports, includes the file.
export const WORKER = "./regex-worker.js";
const TIMEOUT = 2000;
let stop = () => {};

// Safari's engine quits a slow search after about 0.4 seconds and answers that there is no match, even when there is
// one.
// Long texts take longer for good reasons.
export const gaveUp = (slowest, length, vendor) => /^Apple/.test(vendor) && slowest > 200 + length / 5000;

function inWorker(values) {
  stop();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" });
    let timer;
    const end = (settle, value) => {
      clearTimeout(timer);
      worker.terminate();
      settle(value);
    };
    stop = () => end(reject, new Error("Replaced by a newer run"));
    worker.onerror = () =>
      end(
        reject,
        fail("The search could not start. Reload the page.", "No se pudo iniciar la búsqueda. Recarga la página."),
      );
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        // The time starts once the worker has loaded, so a slow connection does not count.
        timer = setTimeout(
          () =>
            end(
              reject,
              fail(
                "Stopped after 2 seconds. This expression is too slow for this text: look for repetitions " +
                  "inside repetitions, such as (a+)+.",
                "Detenida a los 2 segundos. Esta expresión es demasiado lenta para este texto: busca " +
                  "repeticiones dentro de repeticiones, como (a+)+.",
              ),
            ),
          TIMEOUT,
        );
        worker.postMessage(values);
      } else if (data.error) {
        end(reject, new Error(data.error));
      } else {
        end(resolve, data.result);
      }
    };
  });
}

// Each browser words the same mistake in its own way, and always in English.
const MISTAKES = [
  [
    /unterminated (?:group|parenthetical)|missing \)/i,
    "A ( never closes. For a normal one, write \\(.",
    "Un ( no se cierra. Para uno normal, escribe \\(.",
  ],
  [
    /unterminated character class|missing terminating \]/i,
    "A [ never closes. For a normal one, write \\[.",
    "Un [ no se cierra. Para uno normal, escribe \\[.",
  ],
  [
    /unmatched/i,
    "There is a ) without its (. For a normal one, write \\).",
    "Hay un ) sin su (. Para uno normal, escribe \\).",
  ],
  [
    /nothing to repeat/i,
    "There is nothing to repeat before *, +, ? or {}. For a normal one, write \\ before it.",
    "No hay nada que repetir antes de *, +, ? o {}. Para uno normal, escribe \\ delante.",
  ],
  [
    /\\ at end/i,
    "The last \\ has nothing after it. For a normal one, write two.",
    "La última \\ no tiene nada detrás. Para una normal, escribe dos.",
  ],
  [
    /flag/i,
    "The flags can be d, g, i, m, s, u, v and y, each one once, and not u and v together.",
    "Los modificadores pueden ser d, g, i, m, s, u, v e y, cada uno una vez, y no u y v a la vez.",
  ],
];

function explain(message) {
  const [, en, es] = MISTAKES.find(([pattern]) => pattern.test(message)) ?? [];
  return en ? fail(en, es) : fail(message, `La expresión no es válida: ${message}`);
}

// "/\d+/g" as in code looks for the slashes too.
function noMatches(pattern) {
  const [, inside] = /^\/(.+)\/[a-z]*$/.exec(pattern) ?? [];
  if (!inside) return fail("No matches.", "No hay coincidencias.");
  return fail(
    `No matches. Write it without the slashes around: ${inside}`,
    `No hay coincidencias. Escríbela sin las barras de los lados: ${inside}`,
  );
}

export default {
  name: { en: "Regular expression tester", es: "Probar expresiones regulares" },
  about: {
    en: "Find or replace with a JavaScript regular expression and see its groups",
    es: "Busca o reemplaza con una expresión regular de JavaScript y mira sus grupos",
  },
  category: "text",
  fields: [
    {
      id: "pattern",
      type: "text",
      label: { en: "Expression, without slashes", es: "Expresión, sin barras" },
      example: "(?<user>[\\w.]+)@([\\w.]+)",
    },
    {
      id: "flags",
      type: "text",
      label: { en: "Flags", es: "Modificadores" },
      value: "g",
    },
    {
      id: "text",
      type: "textarea",
      label: { en: "Text", es: "Texto" },
      example: "ada@example.com, grace.h@example.org",
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: { find: { en: "Find", es: "Buscar" }, replace: { en: "Find and replace", es: "Buscar y reemplazar" } },
    },
    {
      id: "replacement",
      type: "text",
      label: { en: "Replace with ($1, $<name>, $&)", es: "Reemplazar por ($1, $<nombre>, $&)" },
      value: "",
    },
  ],

  async run(values) {
    if (!values.pattern) throw fail("Type an expression.", "Escribe una expresión.");
    try {
      new RegExp(values.pattern, values.flags);
    } catch (e) {
      throw explain(e.message);
    }
    const { count, slowest, list, replaced } = await (typeof Worker === "undefined"
      ? matchRegex(values)
      : inWorker(values));
    if (gaveUp(slowest, values.text.length, globalThis.navigator?.vendor)) {
      throw fail(
        "This browser gives up on slow expressions without saying so, and there may be matches it did not " +
          "find. This expression is too slow for this text: look for repetitions inside repetitions, such as " +
          "(a+)+.",
        "Este navegador abandona las expresiones lentas sin avisar, y puede haber coincidencias que no " +
          "encontró. Esta expresión es demasiado lenta para este texto: busca repeticiones dentro de " +
          "repeticiones, como (a+)+.",
      );
    }
    if (!count) throw noMatches(values.pattern);
    const parts = [{ label: { en: `Matches: ${count}`, es: `Coincidencias: ${count}` }, value: list }];
    if (replaced !== undefined) {
      parts.unshift({ label: { en: "Replaced text", es: "Texto reemplazado" }, value: replaced });
    }
    return parts;
  },
};
