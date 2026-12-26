// Shows an image as it is in memory. Nothing inside an <img> can run or ask for other files, not even in an SVG.
export function picture(blob, alt) {
  const image = Object.assign(document.createElement("img"), { alt, className: "picture" }), url = URL.createObjectURL(blob);
  image.onload = image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
  return image;
}
