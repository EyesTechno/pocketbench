// The matching rules of gitignore(5). Works on tokens instead of building a RegExp, which could take forever with many
// stars.
import { TextReader } from "./text-reader.js";

// Names such as [[:alpha:]].
const CLASSES = {
  alnum: /[a-z\d]/i,
  alpha: /[a-z]/i,
  blank: /[ \t]/,
  cntrl: /[\0-\x1f\x7f]/,
  digit: /\d/,
  graph: /[!-~]/,
  lower: /[a-z]/,
  print: /[ -~]/,
  punct: /[!-/:-@[-`{-~]/,
  space: /\s/,
  upper: /[A-Z]/,
  xdigit: /[\da-f]/i,
};
const CLASS_NAME = /\[:([a-z]+):\]/y;

const testOfClass = (name) => Object.hasOwn(CLASSES, name) && ((character) => CLASSES[name].test(character));

// Each token is one of these:
// - { char }: that character.
// - { any: true }: one character that is not a slash.
// - { set, not }: one character that passes some of the tests, or none of them.
// - { star: true, deep }: any text, with slashes only if it is deep.
// - { folders: true }: nothing, or folders up to a slash.
class PatternReader extends TextReader {
  // Returns null if the pattern cannot match anything.
  readTokens() {
    const tokens = [];
    while (!this.isOver) {
      const token = this.readToken();
      if (!token) return null;
      tokens.push(token);
    }
    return tokens;
  }

  readToken() {
    if (this.character === "*") return this.readStars();
    if (this.take("?")) return { any: true };
    if (this.take("[")) return this.readSet();
    this.take("\\");
    return this.isOver ? null : { char: this.next() };
  }

  readStars() {
    const start = this.at;
    this.match(/\*+/y);
    // Git compares the plain start of a pattern apart, so in "a**/b" the stars count as if they came first.
    const isFirst = this.text[start - 1] === "/" || !/[*?[\\]/.test(this.text.slice(0, start));
    const isDouble = this.at - start > 1 && isFirst;
    if (!isDouble) return { star: true };
    if (this.isOver || this.text.startsWith("\\/", this.at)) return { star: true, deep: true };
    return this.take("/") ? { folders: true } : { star: true };
  }

  // Reads what goes after a [ up to its ].
  readSet() {
    const not = this.take("!") || this.take("^");
    const set = [];
    // A ] that comes first is one more character.
    while (!set.length || !this.take("]")) {
      const [, name] = this.match(CLASS_NAME) ?? [];
      const test = name ? testOfClass(name) : this.readRange();
      if (!test) return null;
      set.push(test);
    }
    return { set, not };
  }

  // One character of a set, or two with a dash between them.
  readRange() {
    const low = this.readMember();
    const last = this.text[this.at + 1];
    const isRange = this.character === "-" && last !== undefined && last !== "]";
    if (isRange) this.at++;
    const high = isRange ? this.readMember() : low;
    if (low === undefined || high === undefined) return null;
    return (character) => character >= low && character <= high;
  }

  // A character of a set, which can have a \ before.
  readMember() {
    this.take("\\");
    return this.next();
  }

  next() {
    return this.text[this.at++];
  }
}

export const readPattern = (pattern) => new PatternReader(pattern).readTokens();

function matchesOne(token, character) {
  if (token.char) return character === token.char;
  if (character === "/") return false;
  return token.any || token.set.some((test) => test(character)) !== token.not;
}

// Where a token can end, from the positions where the ones before it can.
function advance(token, reached, text) {
  const next = new Uint8Array(text.length + 1);
  let isOpen = 0; // Whether a star that started before can still go on.
  for (let i = 0; i <= text.length; i++) {
    const afterSlash = i > 0 && text[i - 1] === "/";
    if (token.star) {
      if (afterSlash && !token.deep) isOpen = 0;
      isOpen ||= reached[i];
      next[i] = isOpen;
    } else if (token.folders) {
      next[i] = reached[i] || (afterSlash && isOpen) ? 1 : 0;
      isOpen ||= reached[i];
    } else if (i > 0 && reached[i - 1] && matchesOne(token, text[i - 1])) {
      next[i] = 1;
    }
  }
  return next;
}

export function matchesPattern(tokens, text) {
  // Each position says whether the tokens so far can end there.
  let reached = new Uint8Array(text.length + 1);
  reached[0] = 1;
  for (const token of tokens) reached = advance(token, reached, text);
  return !!reached[text.length];
}
