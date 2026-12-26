import { element } from "./element.js";

// Shows an image as it is in memory. Nothing inside an <img> can run or ask for other files, not even in an SVG.
export function picture(blob, alt) {
  const image = element("img", { alt, className: "picture" });
  const url = URL.createObjectURL(blob);
  const forget = () => URL.revokeObjectURL(url);
  image.onload = forget;
  image.onerror = forget;
  image.src = url;
  return image;
}
