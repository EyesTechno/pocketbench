// Prepares a function that does its work in a worker, so that the page keeps answering and something slow can be
// stopped. A new run replaces the one before. `address` is a file of this folder that says { ready: true } once it has
// loaded, and answers what it gets with { result } or { error }.
export function runnerInWorker(address, { milliseconds, tooSlow, notStarted }) {
  let stop = () => {};
  return (values) => {
    stop();
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL(address, import.meta.url), { type: "module" });
      let timer;
      const end = (settle, value) => {
        clearTimeout(timer);
        worker.terminate();
        settle(value);
      };
      stop = () => end(reject, new Error("Replaced by a newer run"));
      worker.onerror = () => end(reject, notStarted);
      worker.onmessage = ({ data }) => {
        if (data.ready) {
          // The time starts once the worker has loaded, so a slow connection does not count.
          timer = setTimeout(() => end(reject, tooSlow), milliseconds);
          worker.postMessage(values);
        } else if (data.error) {
          end(reject, new Error(data.error));
        } else {
          end(resolve, data.result);
        }
      };
    });
  };
}
