// The expressions of the PlantUML preprocessor, as in `!$total = $count + 1` or `!if ($kind == "web")`.
// A value is a text or a whole number, and a number such as 0.5 is a text. True and false are 1 and 0.

const TOKEN = new RegExp([
  String.raw`\s*(?:(?<string>"[^"]*"|'[^']*')`,
  String.raw`(?<number>\d+(?!\.?\d))`,
  String.raw`(?<name>[$%]?[\p{L}_][\p{L}\p{N}_]*|\d+\.\d+)`,
  String.raw`(?<operator>\|\||&&|[=!<>]=|[-+*/()<>!]))`,
].join('|'), 'uy');

// From the last to be calculated to the first.
const LEVELS = [['||'], ['&&'], ['==', '!=', '<', '>', '<=', '>='], ['+', '-'], ['*', '/']];
const CONSTANTS = new Map([['true', 1], ['false', 0]]);

/** The program does not know how to do this part of the preprocessor. */
export class NotSupported extends Error {}

/**
 * @param names what a name is worth: variable(name), and call(name, written) with the texts between the commas.
 *   goDown(action) does the action, and stops a text that is inside itself too many times
 */
export function evaluate(text, names) {
  const expression = new Expression(text, names);
  const value = expression.readLevel(0);
  if (expression.token) throw new NotSupported(text);
  return value;
}

class Expression {
  constructor(text, names) {
    this.text = text.trimEnd();
    this.names = names;
    this.position = 0;
    this.advance();
  }

  advance() {
    this.start = this.position;
    if (this.position === this.text.length) {
      this.token = null;
      return;
    }
    TOKEN.lastIndex = this.position;
    const match = TOKEN.exec(this.text);
    if (!match) throw new NotSupported(this.text);
    this.token = match.groups;
    this.position = TOKEN.lastIndex;
  }

  readLevel(level) {
    if (level === LEVELS.length) return this.readValue();
    let value = this.readLevel(level + 1);
    while (LEVELS[level].includes(this.token?.operator)) {
      const { operator } = this.token;
      this.advance();
      value = calculate(operator, value, this.readLevel(level + 1));
    }
    return value;
  }

  readValue() {
    const { string, number, name, operator } = this.token ?? {};
    if (operator === '(') return this.names.goDown(() => this.readGroup());
    if (operator === '-' || operator === '!') return this.names.goDown(() => this.readOpposite(operator));
    if (name !== undefined && this.text[this.position] === '(') return this.readCall(name);
    this.advance();
    if (string !== undefined) return string.slice(1, -1);
    if (number !== undefined) return Number(number);
    if (name === undefined) throw new NotSupported(this.text);
    // PlantUML takes a name that means nothing as a text.
    return CONSTANTS.get(name.toLowerCase()) ?? this.names.variable(name) ?? name;
  }

  readOpposite(operator) {
    this.advance();
    const value = this.readValue();
    return operator === '-' ? calculate('-', 0, value) : Number(!isTrue(value));
  }

  readGroup() {
    this.advance();
    const value = this.readLevel(0);
    if (this.token?.operator !== ')') throw new NotSupported(this.text);
    this.advance();
    return value;
  }

  readCall(name) {
    const { written, end } = readArguments(this.text, this.position);
    this.position = end;
    this.advance();
    return this.names.call(name, written);
  }
}

function calculate(operator, left, right) {
  const areNumbers = typeof left === 'number' && typeof right === 'number';
  switch (operator) {
    case '||': return Number(isTrue(left) || isTrue(right));
    case '&&': return Number(isTrue(left) && isTrue(right));
    case '==': return Number(String(left) === String(right));
    case '!=': return Number(String(left) !== String(right));
    case '<': return Number(left < right);
    case '>': return Number(left > right);
    case '<=': return Number(left <= right);
    case '>=': return Number(left >= right);
    case '+': return left + right;
    default: if (!areNumbers || (operator === '/' && right === 0)) throw new NotSupported(operator);
  }
  if (operator === '-') return left - right;
  return operator === '*' ? left * right : Math.trunc(left / right);
}

export function isTrue(value) {
  return value !== 0 && value !== '';
}

/** What is between the parenthesis at `start` and the one that closes it, cut at its commas. */
export function readArguments(text, start) {
  const written = [''];
  let quote = null;
  let depth = 0;
  for (let index = start + 1; index < text.length; index += 1) {
    const character = text[index];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"') {
      quote = character;
    } else if (character === ')' && depth === 0) {
      return { written: written.join('') === '' ? [] : written.map((one) => one.trim()), end: index + 1 };
    } else if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth -= 1;
    } else if (character === ',' && depth === 0) {
      written.push('');
      continue;
    }
    written[written.length - 1] += character;
  }
  throw new NotSupported(text);
}
