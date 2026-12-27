// Which lines count between !if, !else and !endif.

export class Conditions {
  constructor() {
    // Each open !if says if its lines count now, and if one of its parts has counted already.
    this.open = [];
  }

  get isAnyOpen() {
    return this.open.length > 0;
  }

  /** If the lines that come now do not count, because of one of the conditions around them. */
  get isSkipping() {
    return this.open.some(({ isTrue }) => !isTrue);
  }

  start(isTrue) {
    this.open.push({ isTrue, wasTrue: isTrue });
  }

  /** If `!elseif` has to look at its test: only when no part before it counted and what is around counts. */
  get needsNextTest() {
    return !this.open.at(-1).wasTrue && this.open.slice(0, -1).every(({ isTrue }) => isTrue);
  }

  /** Goes on to the next part of the last !if. */
  next(isTrue) {
    const last = this.open.at(-1);
    last.isTrue = isTrue;
    last.wasTrue ||= isTrue;
  }

  /** Goes on to its last part, which counts if no other did. */
  otherwise() {
    this.next(!this.open.at(-1).wasTrue);
  }

  end() {
    this.open.pop();
  }
}
