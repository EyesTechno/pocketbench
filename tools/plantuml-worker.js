import { convert } from "./vendor/puml2mermaid/convert.js";

onmessage = ({ data }) => {
  try {
    postMessage({ result: convert(data) });
  } catch (e) {
    postMessage({ error: e.message });
  }
};

postMessage({ ready: true });
