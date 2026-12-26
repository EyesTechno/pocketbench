import { decodeQR } from "./vendor/qr/decode.js";

onmessage = ({ data: images }) => {
  for (const image of images) {
    try {
      return postMessage(decodeQR(image));
    } catch {
      /* not in this one */
    }
  }
  // Light squares on a dark background.
  for (const image of images) {
    for (let i = 0; i < image.data.length; i++) if (i % 4 !== 3) image.data[i] = 255 - image.data[i];
    try {
      return postMessage(decodeQR(image));
    } catch {
      /* not in this one */
    }
  }
  postMessage(null);
};
