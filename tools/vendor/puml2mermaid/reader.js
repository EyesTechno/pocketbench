// Goes through the lines of a diagram and applies the first rule that fits each one.
// A rule is { pattern, read(groups, line, reader) }, and has isFor(line, nextLine) if the pattern is not enough.
// What no rule understands becomes a loss, so nothing disappears without the user knowing.

export const NOT_UNDERSTOOD = 'not understood';
// The reason of what only changes how the diagram looks.
export const STYLING = 'styling';
// Nobody can read a drawing with more, and thousands would fill the memory or the stack.
export const MOST_BLOCKS_INSIDE = 500;

export class TooDeep extends Error {}

export class Reader {
  constructor(lines, losses = []) {
    this.lines = lines;
    this.position = 0;
    this.losses = losses;
    this.understood = [];
    this.missingEnds = new Set();
  }

  /** The last line that was read. */
  get current() {
    return this.lines[this.position - 1];
  }

  next() {
    this.position += 1;
    return this.current;
  }

  /** The lines up to the one that fits `end`, which is read too. Without an end, nothing is taken. */
  takeUntil(end) {
    const start = this.position;
    const length = this.lengthUntil(end);
    if (length === -1) {
      this.lose(this.lines[start - 1], 'this block has no end');
      return [];
    }
    this.position = start + length + 1;
    return this.lines.slice(start, start + length);
  }

  /** An end that is not in the rest of the lines is not looked for again, because each time would read them all. */
  lengthUntil(end) {
    if (this.missingEnds.has(end.source)) return -1;
    for (let position = this.position; position < this.lines.length; position += 1) {
      if (end.test(this.lines[position].text)) return position - this.position;
    }
    this.missingEnds.add(end.source);
    return -1;
  }

  /** Like takeUntil, with the line that fits `end` too. */
  takeThrough(end) {
    const start = this.position;
    this.takeUntil(end);
    return this.lines.slice(start, this.position);
  }

  lose(line, reason) {
    this.losses.push({ line: line.number, text: line.text, reason });
  }

  /** @param open the blocks that are open, each one inside the one before */
  checkDepth(open) {
    if (open.length > MOST_BLOCKS_INSIDE) throw new TooDeep();
  }

  apply(rules) {
    for (let line = this.next(); line; line = this.next()) {
      if (this.applyOne(rules, line)) this.understood.push(line);
      else this.lose(line, NOT_UNDERSTOOD);
    }
  }

  applyOne(rules, line) {
    for (const rule of rules) {
      const match = line.text.match(rule.pattern);
      const isForThis = match && (!rule.isFor || rule.isFor(line, this.lines[this.position]));
      if (isForThis) {
        rule.read(match.groups ?? {}, line, this);
        return true;
      }
    }
    return false;
  }
}
