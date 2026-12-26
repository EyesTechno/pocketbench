import { hashInPieces } from "./rolling.js";

onmessage = async ({ data }) => {
  try {
    postMessage({ result: await hashInPieces(data.file, data.algorithm) });
  } catch {
    postMessage({});
  }
};
