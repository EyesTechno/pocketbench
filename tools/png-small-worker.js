import { smallPng } from "./png-small.js";

onmessage = async ({ data }) => {
  try {
    postMessage({ blob: await smallPng(data.pixels, data.width, data.height) });
  } catch {
    postMessage({});
  }
};
