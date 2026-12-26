import { Worker } from "node:worker_threads";

// The longest result that a client can ask for, in characters.
export const MOST = 200000;
const TIME = 5000, MEMORY = 256, AT_ONCE = 4;
let running = 0;
const waiting = [];

// Runs a tool apart, so that one that takes too long or too much memory can be stopped and the server goes on.
export async function run(id, values, signal) {
  if (running >= AT_ONCE) await new Promise((resolve) => waiting.push(resolve)); else running++;
  try {
    signal?.throwIfAborted();
    return await inWorker(id, values, signal);
  } finally { const next = waiting.shift(); if (next) next(); else running--; }
}

function inWorker(id, values, signal) {
  return new Promise((resolve, reject) => {
    // stdout belongs to the protocol, and the tools have no use for the environment.
    const worker = new Worker(new URL("./worker.js", import.meta.url), { workerData: { id, values, most: MOST }, env: {}, argv: [], execArgv: [], stdout: true, stderr: true, resourceLimits: { maxOldGenerationSizeMb: MEMORY } });
    let timer;
    const end = (settle, value) => { clearTimeout(timer); signal?.removeEventListener("abort", cancel); worker.terminate(); settle(value); };
    const cancel = () => end(reject, new Error("Cancelled."));
    signal?.addEventListener("abort", cancel);
    worker.on("message", ({ ready, results, error }) => {
      // The time starts once the tools have loaded.
      if (ready) timer = setTimeout(() => end(reject, new Error(`Stopped after ${TIME / 1000} seconds: this input is too large or too slow.${id === "regex" ? " Look for repetitions inside repetitions, such as (a+)+." : " Try with a smaller one."}`)), TIME);
      else if (results) end(resolve, results);
      else end(reject, new Error(error));
    });
    worker.on("error", (error) => end(reject, new Error(error.code === "ERR_WORKER_OUT_OF_MEMORY" ? "Stopped: this input needs too much memory. Try with a smaller one." : `The tool failed: ${error.message}`)));
    worker.on("exit", () => end(reject, new Error("The tool stopped before it finished.")));
  });
}
