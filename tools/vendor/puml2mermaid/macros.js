// The variables and macros of a diagram, and how their names are replaced in its lines.

import { BUILTINS, NAME_BUILTINS } from './builtins.js';
import { evaluate, NotSupported, readArguments } from './expression.js';

const NAME = /[$%]?[\p{L}_][\p{L}\p{N}_]*/gu;
const PARAMETER = /^(?<name>\$?[\p{L}_][\p{L}\p{N}_]*)\s*(?:=\s*(?<value>.*))?$/su;
const NAMED_ARGUMENT = /^(?<name>\$[\p{L}_][\p{L}\p{N}_]*)\s*=(?!=)\s*(?<value>.*)$/su;

// A few lines can ask for a text without end: `!define A(x) x x` and then A(A(A(…))).
const MOST_TEXT = 5_000_000;
// To start a procedure takes as long as to write this many letters, more or less.
export const COST_OF_RUNNING = 100;
const MOST_DEPTH = 100;

export class TooLong extends Error {}

export class Macros {
  /** @param run receives the lines of a procedure or a function, and gives its text or its value */
  constructor(run) {
    this.run = run;
    this.macros = new Map();
    this.scopes = [new Map()];
    this.length = 0;
    this.depth = 0;
  }

  /**
   * There can be several with the same name and other parameters.
   * @param macro { kind, body, parameters }, where kind is define, procedure or function
   */
  define(name, macro) {
    const count = macro.parameters?.length;
    const others = (this.macros.get(name) ?? []).filter(({ parameters }) => parameters?.length !== count);
    this.macros.set(name, [...others, macro]);
  }

  /** The one without parentheses, as in `!define KIND class`. */
  findWord(name) {
    return this.macros.get(name)?.find(({ parameters }) => !parameters);
  }

  /** The one that takes this number of values. */
  findCall(name, count) {
    const isEnough = ({ parameters }) => {
      return count <= parameters?.length && parameters.slice(count).every(({ value }) => value !== undefined);
    };
    const possible = this.macros.get(name)?.filter(({ parameters }) => parameters) ?? [];
    return possible.find(isEnough) ?? possible.find(({ parameters }) => count <= parameters.length);
  }

  variable(name) {
    return this.scopes.findLast((scope) => scope.has(name))?.get(name);
  }

  /** Changes the variable where it is. A new one belongs to the procedure that is running. */
  setVariable(name, value, where) {
    this.check(String(value));
    const known = { global: this.scopes[0], local: this.scopes.at(-1) }[where];
    const scope = known ?? this.scopes.findLast((one) => one.has(name)) ?? this.scopes.at(-1);
    scope.set(name, value);
  }

  evaluate(text) {
    this.count(text.length);
    return evaluate(this.expandDefines(text), this);
  }

  /** Counts all the text that is made, to stop in time. */
  count(length) {
    this.length += length;
    if (this.length > MOST_TEXT) throw new TooLong();
  }

  check(text) {
    this.count(text.length + 1);
    return text;
  }

  /** The text with its names replaced. A procedure with several lines gives several. */
  expand(text) {
    const lines = [''];
    const add = (piece) => {
      const [first, ...others] = piece.split('\n');
      lines[lines.length - 1] += first;
      lines.push(...others);
    };
    let position = 0;
    for (const { name, start, end } of this.findNames(text)) {
      if (start < position) continue;
      const found = this.replaceName(name, text, end);
      if (!found) continue;
      add(text.slice(position, start));
      add(String(found.value));
      position = found.end;
    }
    add(text.slice(position));
    return this.check(lines.join('\n'));
  }

  findNames(text) {
    return [...text.matchAll(NAME)].map((match) => ({
      name: match[0], start: match.index, end: match.index + match[0].length,
    }));
  }

  replaceName(name, text, end) {
    const word = this.findWord(name);
    if (word) return { value: this.expandWithout(name, word.body), end };
    if (text[end] === '(' && (this.macros.has(name) || name.startsWith('%'))) {
      const { written, end: callEnd } = readArguments(text, end);
      return { value: this.call(name, written), end: callEnd };
    }
    const value = name.startsWith('$') ? this.variable(name) : undefined;
    return value === undefined ? null : { value, end };
  }

  /** A name inside its own definition is only a word, as in `!define actor actor`. */
  expandWithout(name, text) {
    const known = this.macros.get(name);
    this.macros.delete(name);
    try {
      return this.goDown(() => this.expand(text));
    } finally {
      this.macros.set(name, known);
    }
  }

  // In an expression only the names without parameters are replaced, because the rest are calls.
  expandDefines(text) {
    return text.replace(/"[^"]*"|[\p{L}_][\p{L}\p{N}_]*/gu, (word) => {
      const macro = this.findWord(word);
      return macro ? this.expandWithout(word, macro.body) : word;
    });
  }

  goDown(action) {
    this.depth += 1;
    if (this.depth > MOST_DEPTH) throw new TooLong();
    try {
      return action();
    } finally {
      this.depth -= 1;
    }
  }

  /** @param written the texts between the commas of the call */
  call(name, written) {
    this.check(name);
    const macro = this.findCall(name, written.length);
    if (macro) return this.goDown(() => this.callMacro(macro, name, written));
    const builtin = BUILTINS.get(name.slice(1).toLowerCase());
    const nameBuiltin = NAME_BUILTINS.get(name.slice(1).toLowerCase());
    if (!name.startsWith('%') || !(builtin || nameBuiltin)) throw new NotSupported(name);
    const values = written.map((one) => this.evaluate(one));
    return builtin ? builtin(...values) : nameBuiltin(this, ...values);
  }

  callMacro(macro, name, written) {
    const isText = macro.isUnquoted || macro.kind === 'define';
    const read = (text) => (isText ? this.expand(unquoted(text)) : this.evaluate(text));
    const values = new Map();
    const others = [...macro.parameters];
    for (const text of written) {
      const named = text.match(NAMED_ARGUMENT)?.groups;
      const parameter = named ? others.find((one) => one.name === named.name) : others[0];
      if (!parameter) throw new NotSupported(name);
      others.splice(others.indexOf(parameter), 1);
      values.set(parameter.name, read(named ? named.value : text));
    }
    for (const { name: missing, value } of others) values.set(missing, value ? this.evaluate(value) : '');
    return macro.kind === 'define' ? this.fill(name, macro, values) : this.runBody(macro, values);
  }

  /** The parameters of a !define are words, and `##` joins them to what is next to them. */
  fill(name, macro, values) {
    const text = macro.body.replace(NAME, (word) => values.get(word) ?? word).replaceAll('##', '');
    return this.expandWithout(name, this.check(text));
  }

  runBody(macro, values) {
    this.scopes.push(values);
    try {
      return this.run(macro);
    } finally {
      this.scopes.pop();
    }
  }
}

/** The names between the parentheses of a definition, with the value that each one has if the call does not say it. */
export function readParameters(text) {
  return readArguments(`(${text})`, 0).written.map((one) => {
    const parameter = one.match(PARAMETER)?.groups;
    if (!parameter) throw new NotSupported(text);
    return parameter;
  });
}

function unquoted(text) {
  return /^"[^"]*"$/.test(text) ? text.slice(1, -1) : text;
}
