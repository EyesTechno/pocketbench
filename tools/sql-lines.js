import { clauseAt, hasList, joinsQueries, startsQuery } from "./sql-clauses.js";
import { isComment, needsSpace } from "./sql-spaces.js";
import { flat } from "./sql-tree.js";

const WIDE = 60;
const WIDE_QUERY = 40;

const isEnd = (item) => item?.kind === "end";

// Their OR is not of a condition: CREATE OR REPLACE, and INSERT OR UPDATE in a trigger.
const COMMANDS = /^(create|insert|update|delete)$/;

function gapBetween(earlier, previous, token) {
  if (previous && (isEnd(previous) || isEnd(token))) return "\n";
  return needsSpace(earlier, previous, token) ? " " : "";
}

// Everything in one row, or null if it is longer than `most` or if a comment or a text needs a new line. An end such
// as GO always has its own.
export function inOneRow(items, write, { most = Infinity, allowBreaks = false } = {}) {
  let text = "";
  let previous;
  let earlier;
  for (const token of flat(items)) {
    if (!allowBreaks && (token.kind === "comment" || token.value.includes("\n"))) return null;
    text += gapBetween(earlier, previous, token) + write(token);
    if (text.length > most) return null;
    earlier = previous;
    previous = token;
  }
  return text;
}

// Writes a query with a line for each part.
export class Lines {
  #write;
  #tab;
  #lines = [];
  #now = "";
  #isEmpty = true;
  #level = 0;
  // A comment with -- took the rest of the line.
  #isOver = false;
  #previous;
  #earlier;

  constructor(write, tab) {
    this.#write = write;
    this.#tab = tab;
  }

  format(items) {
    this.#block(items, 0, false);
    this.#newLine(0);
    return this.#lines.join("\n").trim();
  }

  #newLine(level) {
    if (!this.#isEmpty) this.#lines.push(this.#now.trimEnd());
    this.#now = this.#tab.repeat(level);
    this.#isEmpty = true;
    this.#level = level;
    this.#isOver = false;
  }

  #put(token) {
    if (this.#isOver || (isComment(token) && token.line)) this.#newLine(this.#level);
    const space = !this.#isEmpty && needsSpace(this.#earlier, this.#previous, token);
    this.#now += (space ? " " : "") + this.#write(token);
    this.#isEmpty = false;
    if (token.kind === "comment") {
      this.#isOver = true;
    } else {
      this.#earlier = this.#previous;
      this.#previous = token;
    }
  }

  // Starts a line for what comes at `at`, and returns where that is: a comment on the same line stays there.
  #nextLine(items, at, level) {
    while (isComment(items[at]) && !items[at].line) this.#put(items[at++]);
    this.#newLine(level);
    return at;
  }

  // An end such as GO goes on a line of its own, next to the command that it ends.
  #end(item) {
    this.#newLine(0);
    if (this.#lines.at(-1) === "") this.#lines.pop();
    this.#put(item);
  }

  #item(item, level) {
    if (item.open) this.#group(item, level);
    else this.#put(item);
  }

  #group(group, level) {
    const { open, items, close } = group;
    const start = items.find((item) => !isComment(item));
    const isQuery = open.value === "(" && startsQuery(start);
    const isWindow = start?.low === "partition" || start?.low === "order";
    const most = isQuery && !isWindow ? WIDE_QUERY : WIDE;
    if (inOneRow([group], this.#write, { most }) !== null) {
      for (const token of flat([group])) this.#put(token);
      return;
    }

    this.#put(open);
    if (open.low === "case") {
      this.#cases(items, level + 1);
    } else {
      const at = this.#nextLine(items, 0, level + 1);
      this.#block(items.slice(at), level + 1, isQuery);
    }
    this.#newLine(level);
    this.#put(close);
  }

  #cases(items, level) {
    for (let at = 0; at < items.length; at++) {
      if (items[at].low === "when" || items[at].low === "else") at = this.#nextLine(items, at, level);
      this.#item(items[at], level);
    }
  }

  // A query, or what is between parentheses: a list or a condition.
  #block(items, level, isQuery) {
    const block = newBlock(items, level, isQuery);
    let at = 0;
    while (at < items.length) at = this.#next(block, at);
  }

  // Writes what is at `at`, and returns where the next thing is.
  #next(block, at) {
    const item = block.items[at];
    const found = mayStartClause(block, at) ? clauseAt(block.items, at, block.clause !== "") : null;
    if (found) return this.#clause(block, at, found);
    if (item.value === ";" || isEnd(item)) return this.#endOfCommand(block, at);
    return this.#part(block, at);
  }

  #clause(block, at, { name, size }) {
    const { items, level } = block;
    if (at) this.#newLine(level);
    for (const word of items.slice(at, at + size)) this.#put(word);
    let next = at + size;
    startClause(block, name);
    this.#level = level + 1;
    if (joinsQueries(name)) return next;

    if (name === "select" && /^(distinct|all)$/.test(items[next]?.low)) this.#put(items[next++]);
    block.breaksAtCommas = hasList(name) && hasSeveral(items, next);
    return block.breaksAtCommas ? this.#nextLine(items, next, block.inner) : next;
  }

  #endOfCommand(block, at) {
    const { items, level } = block;
    if (isEnd(items[at])) this.#end(items[at]);
    else this.#put(items[at]);
    const next = this.#nextLine(items, at + 1, level);
    if (next < items.length) this.#lines.push("");
    Object.assign(block, newBlock(items, level, false));
    this.#previous = undefined;
    this.#earlier = undefined;
    return next;
  }

  // A part of a clause: a value, an operator, a comma...
  #part(block, at) {
    const { items, level, inner } = block;
    const item = items[at];
    if (startsCondition(block, at) && !this.#isEmpty) this.#newLine(inner);
    this.#item(item, this.#level);
    const isListed = block.inQuery ? block.breaksAtCommas : !block.clause && level > 0;
    return item.value === "," && isListed ? this.#nextLine(items, at + 1, inner) : at + 1;
  }
}

// What is known while a query or a parenthesis is written. `inner` is the level of what is inside its clause, and
// `betweens` counts those that still wait for their AND.
const newBlock = (items, level, inQuery) => ({
  items,
  level,
  inner: level,
  inQuery,
  clause: "",
  breaksAtCommas: true,
  betweens: 0,
});

function startClause(block, name) {
  block.inQuery = true;
  block.betweens = 0;
  if (name !== "join" || block.clause !== "from") block.clause = name;
  block.inner = joinsQueries(name) ? block.level : block.level + 1;
}

// Outside a query, only some words start one: in CREATE TABLE, for example, ON and SET do not.
function mayStartClause({ items, inQuery }, at) {
  const item = items[at];
  if (item.open || !item.low) return false;
  return inQuery || /^(select|with|merge)$/.test(item.low) || (at === 0 && startsQuery(item));
}

// Whether an AND or an OR joins two conditions here. The AND of BETWEEN 1 AND 2 does not.
function startsCondition(block, at) {
  const { low } = block.items[at];
  if (low === "between") block.betweens++;
  if (low === "and" && block.betweens) {
    block.betweens--;
    return false;
  }
  return /^(and|or)$/.test(low) && !COMMANDS.test(block.items[at - 1]?.low);
}

// Whether the clause that starts at a place has more than one thing in its list.
function hasSeveral(items, at) {
  for (; at < items.length && !clauseAt(items, at, true); at++) {
    if (items[at].value === ",") return true;
    if (items[at].value === ";" || isEnd(items[at])) return false;
  }
  return false;
}
