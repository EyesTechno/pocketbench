// The numbers of the messages in a sequence diagram, as in: autonumber 10 5
//
// Mermaid goes on counting while the numbers are off, and a second `autonumber` does not start again. So the count is
// kept here, and after the first message each `autonumber` is written with its start.

import { STYLING } from './reader.js';
import { toPlainText, unquote } from './text.js';

const FORMAT = String.raw`(?:\s+(?<format>"[^"]*"))?`;
// autonumber 10 5 "<b>[000]"
const START = new RegExp(String.raw`^autonumber(?:\s+(?<start>\d+)(?:\s+(?<step>\d+))?)?${FORMAT}$`, 'i');
// autonumber resume 5 "<b>[000]"
const RESUME = new RegExp(String.raw`^autonumber\s+resume(?:\s+(?<step>\d+))?${FORMAT}$`, 'i');
// "<b>0" and "##" are the number alone.
const NUMBER_ALONE = /^(?:0|#+)$/;
const NO_FORMAT = 'Mermaid cannot format the numbers';

export class Numbers {
  constructor(reader) {
    this.reader = reader;
    this.next = 1;
    this.step = 1;
    this.isOn = false;
    this.hasMessages = false;
  }

  count() {
    this.hasMessages = true;
    if (this.isOn) this.next += this.step;
  }

  start({ start = 1, step = 1, format }, line) {
    this.next = Number(start);
    this.step = Number(step);
    if (this.next === 0) this.reader.lose(line, 'Mermaid cannot count from 0, so it counts from 1');
    this.loseFormat(format, line);
    return this.turnOn();
  }

  resume({ step = this.step, format }, line) {
    this.step = Number(step);
    this.loseFormat(format, line);
    return this.turnOn();
  }

  turnOn() {
    this.isOn = true;
    if (!this.hasMessages && this.next <= 1 && this.step === 1) return 'autonumber';
    const start = `autonumber ${Math.max(this.next, 1)}`;
    return this.step === 1 ? start : `${start} ${this.step}`;
  }

  turnOff() {
    this.isOn = false;
    return 'autonumber off';
  }

  loseFormat(format, line) {
    if (!format) return;
    this.reader.lose(line, NUMBER_ALONE.test(toPlainText(unquote(format))) ? STYLING : NO_FORMAT);
  }
}

/** @param write puts a line in the diagram */
export function numberRules(numbers, write) {
  return [
    { pattern: START, read: (groups, line) => write(numbers.start(groups, line)) },
    { pattern: RESUME, read: (groups, line) => write(numbers.resume(groups, line)) },
    { pattern: /^autonumber\s+stop$/i, read: () => write(numbers.turnOff()) },
    // autonumber 1.1.1
    {
      pattern: /^autonumber\s+\d/i,
      read: (_, line, reader) => {
        reader.lose(line, NO_FORMAT);
        write(numbers.start({}, line));
      },
    },
    // autonumber inc A
    { pattern: /^autonumber\b/i, read: (_, line, reader) => reader.lose(line, NO_FORMAT) },
  ];
}
