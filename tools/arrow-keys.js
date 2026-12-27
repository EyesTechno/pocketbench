const LONG_STEP = 20; // With Shift, an arrow key moves one part of these.
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// The arrow keys move an element that has the focus. `move` gets how much, in pixels of the image, and `sizeOf` returns
// the size of that image.
export function followKeys(target, sizeOf, move) {
  target.onkeydown = (event) => {
    const arrow = ARROWS[event.key];
    if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const { width, height } = sizeOf();
    const step = event.shiftKey ? Math.max(1, Math.round(Math.max(width, height) / LONG_STEP)) : 1;
    move(arrow[0] * step, arrow[1] * step);
  };
}
