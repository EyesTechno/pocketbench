import { fail } from "./fail.js";
import { matchRegex } from "./regex-match.js";

// Exported so that the offline copy, which follows imports and exports, includes the file.
export const WORKER = "./regex-worker.js";
const TIMEOUT = 2000;
let stop = () => {};

function inWorker(values) {
  stop();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" });
    let timer;
    const end = (settle, value) => { clearTimeout(timer); worker.terminate(); settle(value); };
    stop = () => end(reject, new Error("Replaced by a newer run"));
    worker.onerror = () => end(reject, fail("The search could not start. Reload the page.", "No se pudo iniciar la búsqueda. Recarga la página."));
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        // The time starts once the worker has loaded, so a slow connection does not count.
        timer = setTimeout(() => end(reject, fail("Stopped after 2 seconds. This expression is too slow for this text: look for repetitions inside repetitions, such as (a+)+.", "Detenida a los 2 segundos. Esta expresión es demasiado lenta para este texto: busca repeticiones dentro de repeticiones, como (a+)+.")), TIMEOUT);
        worker.postMessage(values);
      } else if (data.error) end(reject, new Error(data.error)); else end(resolve, data.result);
    };
  });
}

export default {
  name: { en: "Regular expression tester", es: "Probar expresiones regulares" },
  about: { en: "Find or replace with a JavaScript regular expression and see its groups", es: "Busca o reemplaza con una expresión regular de JavaScript y mira sus grupos" },
  category: "text",
  fields: [
    { id: "pattern", type: "text", label: { en: "Expression, without slashes", es: "Expresión, sin barras" }, example: "(?<user>[\\w.]+)@([\\w.]+)" },
    { id: "flags", type: "text", label: { en: "Flags", es: "Modificadores" }, value: "g" },
    { id: "text", type: "textarea", label: { en: "Text", es: "Texto" }, example: "ada@example.com, grace.h@example.org" },
    { id: "mode", type: "select", label: { en: "Action", es: "Acción" }, options: { find: { en: "Find", es: "Buscar" }, replace: { en: "Find and replace", es: "Buscar y reemplazar" } } },
    { id: "replacement", type: "text", label: { en: "Replace with ($1, $<name>, $&)", es: "Reemplazar por ($1, $<nombre>, $&)" }, value: "" },
  ],
  async run(values) {
    if (!values.pattern) throw fail("Type an expression.", "Escribe una expresión.");
    try { new RegExp(values.pattern, values.flags); } catch (e) { throw fail(e.message, `La expresión no es válida: ${e.message}`); }
    const { count, list, replaced } = await (typeof Worker === "undefined" ? matchRegex(values) : inWorker(values));
    if (!count) throw fail("No matches.", "No hay coincidencias.");
    const parts = [{ label: { en: `Matches: ${count}`, es: `Coincidencias: ${count}` }, value: list }];
    if (replaced !== undefined) parts.unshift({ label: { en: "Replaced text", es: "Texto reemplazado" }, value: replaced });
    return parts;
  },
};
