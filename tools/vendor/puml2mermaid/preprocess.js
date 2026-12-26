// Does what PlantUML does before it reads a diagram: replaces variables and macros, chooses the lines of each !if,
// and puts the lines of other files in the place of each !include.

import { c4KindOf, c4Library, isC4Library } from './c4.js';
import { isTrue, NotSupported } from './expression.js';
import { COST_OF_RUNNING, Macros, readParameters, TooLong } from './macros.js';
import { Reader } from './reader.js';
import { findDiagrams } from './source.js';

const NAME = String.raw`[$%]?[\p{L}_][\p{L}\p{N}_]*`;
const FUNCTION = String.raw`^!(?<unquoted>unquoted\s+)?(?:final\s+)?(?<kind>procedure|function)\s+(?<name>${NAME})\s*`;
const ASSIGNMENT = /^!(?:(?<where>global|local)\s+)?(?<name>\$[\p{L}\p{N}_]+)\s*(?<weak>\?)?=\s*(?<value>.*)$/iu;
const DEFINE = new RegExp(String.raw`^!define\s+(?<name>${NAME})(?:\((?<parameters>.*?)\))?(?:\s+(?<body>.*))?$`, 'iu');
const LONG_DEFINE = new RegExp(String.raw`^!definelong\s+(?<name>${NAME})(?:\((?<parameters>.*)\))?$`, 'iu');
const SHORT_FUNCTION = new RegExp(String.raw`${FUNCTION}\((?<parameters>.*?)\)\s*!?return\b\s*(?<value>.*)$`, 'iu');
const LONG_FUNCTION = new RegExp(String.raw`${FUNCTION}\((?<parameters>.*)\)$`, 'iu');
const PREPROCESSOR = 'this part of the preprocessor is not supported';

/**
 * @param lines the lines of a diagram, without comments
 * @param readInclude receives a path and the file that names it, and gives { text, file } or throws the reason
 *   why it is not read
 * @returns {{ lines?: object[], losses?: object[], problem?: string }}
 */
export function preprocess(lines, readInclude) {
  const preprocessor = new Preprocessor(readInclude);
  try {
    return { lines: preprocessor.run(lines), losses: preprocessor.losses };
  } catch (error) {
    if (error instanceof TooLong) return { problem: 'its macros make a text without end, or almost' };
    throw error;
  }
}

class Preprocessor {
  constructor(readInclude) {
    this.readInclude = readInclude;
    this.macros = new Macros((macro) => this.runMacro(macro));
    this.losses = [];
    this.included = new Set();
    this.file = undefined;
  }

  /** @returns the lines that are left. Each one keeps the number of the line of the diagram that it comes from. */
  run(lines, frame = {}) {
    this.macros.count(COST_OF_RUNNING);
    const written = [];
    const conditions = [];
    const isSkipped = () => frame.isDone || conditions.some(({ isOpen }) => !isOpen);
    const reader = new Reader(lines, this.losses);
    reader.apply([
      ...this.conditionRules(conditions),
      { pattern: /^/, isFor: isSkipped, read: () => {} },
      ...this.definitionRules(),
      ...this.includeRules(written),
      statement(/^!return\b\s*(?<value>.*)$/i, ({ value }) => {
        Object.assign(frame, { value: this.macros.evaluate(value), isDone: true });
      }),
      { pattern: /^!(?:startsub|endsub|log|assert|dump_memory)\b/i, read: () => {} },
      { pattern: /^!(?:theme|pragma|option)\b/i, read: (_, line) => written.push(line) },
      statement(/^!while\b\s*(?<test>.*)$/i, ({ test }) => {
        const body = reader.takeUntil(/^!endwhile\b/i);
        while (!frame.isDone && isTrue(this.macros.evaluate(test))) written.push(...this.run(body, frame));
      }),
      { pattern: /^!foreach\b/i, read: skipLoop },
      { pattern: /^!/, read: (_, line) => reader.lose(line, PREPROCESSOR) },
      { pattern: /^/, read: (_, line) => written.push(...this.expandLine(line)) },
    ]);
    return written;
  }

  expandLine(line) {
    try {
      const texts = this.macros.expand(line.text).split('\n').map((text) => text.trim()).filter(Boolean);
      return texts.map((text) => ({ text, number: line.number }));
    } catch (error) {
      if (!(error instanceof NotSupported)) throw error;
      this.losses.push({ line: line.number, text: line.text, reason: PREPROCESSOR });
      return [line];
    }
  }

  runMacro({ kind, body }) {
    const frame = { value: '' };
    const lines = this.run(body, frame);
    return kind === 'function' ? frame.value : lines.map(({ text }) => text).join('\n');
  }

  /** Each open !if says if its lines count, and if one of its parts has counted already. */
  conditionRules(conditions) {
    const open = (isOpen) => conditions.push({ isOpen, wasOpen: isOpen });
    const isDefined = (name) => this.macros.macros.has(name) || this.macros.variable(name) !== undefined;
    const isInsideSkipped = () => conditions.slice(0, -1).some(({ isOpen }) => !isOpen);
    const change = (condition, isOpen) => Object.assign(condition, { isOpen, wasOpen: condition.wasOpen || isOpen });
    const evaluate = (text, line, reader) => {
      try {
        return isTrue(this.macros.evaluate(text));
      } catch (error) {
        if (!(error instanceof NotSupported)) throw error;
        reader.lose(line, PREPROCESSOR);
        return false;
      }
    };
    const isSkipped = () => conditions.some(({ isOpen }) => !isOpen);
    return [
      { pattern: /^!if(?<not>n?)def\s+(?<name>\S+)$/i,
        read: ({ not, name }) => open(isDefined(name) !== (not !== '')) },
      { pattern: /^!if\b\s*(?<test>.*)$/i,
        read: ({ test }, line, reader) => open(!isSkipped() && evaluate(test, line, reader)) },
      { pattern: /^!else\s*if\b\s*(?<test>.*)$/i, isFor: () => conditions.length > 0,
        read: ({ test }, line, reader) => {
          const condition = conditions.at(-1);
          change(condition, !condition.wasOpen && !isInsideSkipped() && evaluate(test, line, reader));
        } },
      { pattern: /^!else\b/i, isFor: () => conditions.length > 0,
        read: () => change(conditions.at(-1), !conditions.at(-1).wasOpen) },
      { pattern: /^!endif\b/i, isFor: () => conditions.length > 0, read: () => conditions.pop() },
    ];
  }

  definitionRules() {
    const { macros } = this;
    const define = ({ name, parameters }, body) => macros.define(name, {
      kind: 'define', body, parameters: parameters === undefined ? null : readParameters(parameters),
    });
    const defineFunction = ({ unquoted, kind, name, parameters }, body) => macros.define(name, {
      kind: kind.toLowerCase(), body, isUnquoted: Boolean(unquoted), parameters: readParameters(parameters),
    });
    return [
      statement(ASSIGNMENT, ({ where, name, weak, value }) => {
        if (weak && macros.variable(name) !== undefined) return;
        macros.setVariable(name, macros.evaluate(value), where?.toLowerCase());
      }),
      statement(DEFINE, (groups) => define(groups, groups.body ?? '')),
      statement(LONG_DEFINE, (groups, line, reader) => {
        define(groups, reader.takeUntil(/^!enddefinelong\b/i).map(({ text }) => text).join('\n'));
      }),
      { pattern: /^!undef\s+(?<name>\S+)$/i, read: ({ name }) => macros.macros.delete(name) },
      statement(SHORT_FUNCTION, (groups, line) => {
        defineFunction(groups, [{ ...line, text: `!return ${groups.value}` }]);
      }),
      statement(LONG_FUNCTION, (groups, line, reader) => {
        defineFunction(groups, reader.takeUntil(/^!end\s*(?:procedure|function)\b/i));
      }),
    ];
  }

  includeRules(written) {
    return [
      statement(/^!include(?<kind>sub|_many|_once|url)?\s+(?<target>.+)$/i, ({ kind, target }, line, reader) => {
        try {
          written.push(...this.include(kind?.toLowerCase(), this.macros.expand(target), line));
        } catch (error) {
          if (error instanceof TooLong || error instanceof NotSupported) throw error;
          reader.lose(line, `${error.message}, so what it defines is missing`);
        }
      }),
    ];
  }

  include(kind, target, { number }) {
    const [path, part] = target.replace(/^"(.*)"$/, '$1').replaceAll('\\', '/').split('!');
    const c4Kind = c4KindOf(path);
    if (c4Kind && !this.isOwnFile(path)) return this.run(c4Library(c4Kind).map((text) => ({ text, number })));
    if (/^https?:/i.test(path) || kind === 'url') throw new Error('nothing is downloaded');
    if (path.startsWith('<')) throw new Error('the library of PlantUML is not here');
    if (part !== undefined && kind !== 'sub') throw new NotSupported(target);
    if (!this.readInclude) throw new Error('the file is not read');
    const { text, file } = this.readInclude(path, this.file);
    if (this.included.has(file) && kind !== '_many' && kind !== 'sub') return [];
    this.included.add(file);
    const [{ lines }] = findDiagrams(text);
    const chosen = kind === 'sub' ? linesOfPart(lines, part) : lines;
    return this.runFile(file, chosen.map((line) => ({ text: line.text, number })));
  }

  /** If the file is there, and is not a copy of the C4 library. */
  isOwnFile(path) {
    if (!this.readInclude) return false;
    try {
      return !isC4Library(this.readInclude(path, this.file).text);
    } catch {
      return false;
    }
  }

  /** The paths inside a file are relative to it. */
  runFile(file, lines) {
    const outer = this.file;
    this.file = file;
    try {
      return this.macros.goDown(() => this.run(lines));
    } finally {
      this.file = outer;
    }
  }
}

/** A rule that says so when it needs something that is not supported. */
function statement(pattern, read) {
  return {
    pattern,
    read: (groups, line, reader) => {
      try {
        read(groups, line, reader);
      } catch (error) {
        if (!(error instanceof NotSupported)) throw error;
        reader.lose(line, PREPROCESSOR);
      }
    },
  };
}

function skipLoop(_, line, reader) {
  reader.lose(line, PREPROCESSOR);
  reader.takeUntil(/^!endfor/i);
}

function linesOfPart(lines, part) {
  const start = lines.findIndex(({ text }) => text.match(/^!startsub\s+(\S+)/i)?.[1] === part);
  if (start === -1) throw new Error(`the file has no part ${part}`);
  const length = lines.slice(start).findIndex(({ text }) => /^!endsub\b/i.test(text));
  return lines.slice(start + 1, length === -1 ? undefined : start + length);
}
