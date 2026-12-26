import { matchRegex } from "./regex-match.js";

onmessage = ({ data }) => {
  try {
    postMessage({ result: matchRegex(data) });
  } catch (e) {
    postMessage({ error: e.message });
  }
};

postMessage({ ready: true });
