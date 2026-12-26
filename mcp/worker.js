import { parentPort, workerData } from "node:worker_threads";

// No tool needs the network. Without these, none can start to use it by mistake.
for (const name of ["fetch", "WebSocket", "EventSource"]) delete globalThis[name];

const { id, values, most } = workerData;
const tools = await import("../tools/index.js");
parentPort.postMessage({ ready: true });

try {
  const result = await tools[id].run(values, "en");
  const parts = typeof result === "string" ? [{ label: { en: "Result" }, value: result }] : result;
  // The page can also draw some results. Only their texts leave here, and no more of them than anyone can ask for.
  parentPort.postMessage({
    results: parts.map(({ label, value }) => ({ label: label.en, value: value.slice(0, most), length: value.length })),
  });
} catch (error) {
  parentPort.postMessage({ error: error.text?.en || error.message });
}
