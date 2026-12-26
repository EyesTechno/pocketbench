// What a pointer does on the image of a crop: moves the part to keep, changes one of its edges or marks another part.
import { isWhole, moveBox, resizeBox, stretch } from "./crop-box.js";

const REACH = { mouse: 10, other: 24 }; // How near an edge has to be to take it, in pixels of the screen.
const SMALLEST_DRAG = 4; // A shorter one is only a click.

const isInside = ({ clientX, clientY }, { left, right, top, bottom }) =>
  clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;

// Which edge or corner of the frame is under the pointer, as { across, down }, or null.
function edgeAt({ clientX, clientY, pointerType }, frame) {
  const reach = pointerType === "mouse" ? REACH.mouse : REACH.other;
  const sideAt = (at, start, end) => {
    if (at < start - reach || at > end + reach) return null;
    // Inside a small frame there is always some room left to move it.
    const inner = Math.min(reach, (end - start) / 3);
    if (at < start + inner) return -1;
    return at > end - inner ? 1 : 0;
  };
  const across = sideAt(clientX, frame.left, frame.right);
  const down = sideAt(clientY, frame.top, frame.bottom);
  if (across === null || down === null) return null;
  return across || down ? { across, down } : null;
}

function cursorAt(event, frame, canMove) {
  const edge = edgeAt(event, frame);
  if (!edge) return canMove && isInside(event, frame) ? "move" : "crosshair";
  if (!edge.across) return "ns-resize";
  if (!edge.down) return "ew-resize";
  return edge.across === edge.down ? "nwse-resize" : "nesw-resize";
}

function resizing(box, edge, start, size, ratio) {
  // The edge does not jump to the pointer, which can be a little apart.
  const apart = {
    x: (edge.across > 0 ? box.x + box.width : box.x) - start.x,
    y: (edge.down > 0 ? box.y + box.height : box.y) - start.y,
  };
  return (point) => resizeBox(box, edge, { x: point.x + apart.x, y: point.y + apart.y }, size, ratio);
}

const moving = (box, start, size) => (point) => moveBox(box, point.x - start.x, point.y - start.y, size);

function marking(start, size, ratio) {
  return (point) => {
    const goesLeft = point.x < start.x || start.x === size.width;
    const goesUp = point.y < start.y || start.y === size.height;
    return stretch(start, { across: goesLeft ? -1 : 1, down: goesUp ? -1 : 1 }, point, size, ratio);
  };
}

// `read` gives the { box, size, ratio } of the moment, `frame` is the element around the part to keep, and `change`
// gets each new box.
export function followPointer(stage, frame, read, change) {
  let drag = null;

  // The point of the image under the pointer, or the nearest one.
  function pointOf({ clientX, clientY }, { width, height }) {
    const area = stage.getBoundingClientRect();
    const share = (at, start, length) => Math.min(1, Math.max(0, (at - start) / length));
    return {
      x: Math.round(share(clientX, area.left, area.width) * width),
      y: Math.round(share(clientY, area.top, area.height) * height),
    };
  }

  function start(event) {
    const { box, size, ratio } = read();
    const area = frame.getBoundingClientRect();
    const point = pointOf(event, size);
    const edge = edgeAt(event, area);
    if (edge) return resizing(box, edge, point, size, ratio);
    // The whole image cannot move, so a drag from its middle marks another part.
    if (isInside(event, area) && !isWhole(box, size)) return moving(box, point, size);
    return marking(point, size, ratio);
  }

  stage.onpointerdown = (event) => {
    if (event.button || !event.isPrimary) return;
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
    drag = { from: event, boxAt: start(event), isLong: false };
    frame.focus({ preventScroll: true });
  };
  stage.onpointermove = (event) => {
    const { box, size } = read();
    if (!drag) {
      stage.style.cursor = cursorAt(event, frame.getBoundingClientRect(), !isWhole(box, size));
      return;
    }
    if (!event.isPrimary) return;
    const { from, boxAt } = drag;
    const distance = Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY);
    drag.isLong ||= distance >= SMALLEST_DRAG;
    if (drag.isLong) change(boxAt(pointOf(event, size)));
  };
  const end = () => {
    drag = null;
  };
  stage.onpointerup = end;
  stage.onpointercancel = end;
}
