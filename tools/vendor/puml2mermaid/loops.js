// The lines that join a thing with itself. Mermaid 11.4 draws only the last one of each thing.

const NOT_DRAWN = 'Mermaid 11.4 draws only the last of the lines that join a thing with itself';

export class Loops {
  constructor(reader) {
    this.reader = reader;
    this.lastLines = new Map();
  }

  /** @param line where the line between the two things is written */
  add(from, to, line) {
    if (from !== to) return;
    if (this.lastLines.has(from)) this.reader.lose(this.lastLines.get(from), NOT_DRAWN);
    this.lastLines.set(from, line);
  }
}
