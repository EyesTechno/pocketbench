// A list that opens over the page, next to the field that it belongs to.

const TALLEST = 320; // Pixels of the list.
const GAP = 2; // Pixels between the field and the list.

// Goes under the field, or over it if there is more room, such as when a keyboard covers half of the screen.
function place(popup, box) {
  const { left, top, bottom, width } = box.getBoundingClientRect();
  const { offsetTop, height } = visualViewport;
  const roomUnder = offsetTop + height - bottom - GAP;
  const roomOver = top - offsetTop - GAP;
  const goesOver = roomUnder < TALLEST && roomOver > roomUnder;
  Object.assign(popup.style, {
    left: `${left}px`,
    width: `${width}px`,
    top: goesOver ? "auto" : `${bottom + GAP}px`,
    bottom: goesOver ? `${document.documentElement.clientHeight - top + GAP}px` : "auto",
    maxHeight: `${Math.min(TALLEST, goesOver ? roomOver : roomUnder)}px`,
  });
}

// `popup` is an element with `popover`, inside `box`.
export function openUnder(popup, box) {
  const isOpen = () => popup.matches(":popover-open");
  const follow = () => place(popup, box);
  // The page can scroll inside any of its panels.
  const followScroll = (event) => {
    if (!popup.contains(event.target)) follow();
  };

  return {
    isOpen,
    open() {
      if (isOpen()) return;
      popup.showPopover();
      follow();
      visualViewport.addEventListener("resize", follow);
      addEventListener("scroll", followScroll, true);
    },
    close() {
      if (isOpen()) popup.hidePopover();
      visualViewport.removeEventListener("resize", follow);
      removeEventListener("scroll", followScroll, true);
    },
  };
}
