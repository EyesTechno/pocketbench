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
    let inQuery = isQuery;
    let clause = "";
    let breaksAtCommas = true;
    let betweens = 0;
    let inner = level;

    for (let at = 0; at < items.length; at++) {
      const item = items[at];
      const found = this.#mayStartClause(item, at, inQuery) ? clauseAt(items, at, clause !== "") : null;

      if (found) {
        if (at) this.#newLine(level);
        const end = at + found.size;
        while (at < end) this.#put(items[at++]);
        at--;
        inQuery = true;
        betweens = 0;
        if (found.name !== "join" || clause !== "from") clause = found.name;
        inner = joinsQueries(found.name) ? level : level + 1;
        this.#level = level + 1;
        if (joinsQueries(found.name)) continue;

        if (found.name === "select" && /^(distinct|all)$/.test(items[at + 1]?.low)) this.#put(items[++at]);
        breaksAtCommas = hasList(found.name) && hasSeveral(items, at + 1);
        if (breaksAtCommas) at = this.#nextLine(items, at + 1, inner) - 1;
        continue;
      }

      if (item.value === ";" || isEnd(item)) {
        if (isEnd(item)) this.#end(item);
        else this.#put(item);
        at = this.#nextLine(items, at + 1, level) - 1;
        if (at + 1 < items.length) this.#lines.push("");
        inQuery = false;
        clause = "";
        breaksAtCommas = true;
        inner = level;
        this.#previous = undefined;
        this.#earlier = undefined;
        continue;
      }

      if (item.low === "between") betweens++;
      const isCondition = /^(and|or)$/.test(item.low) && !COMMANDS.test(items[at - 1]?.low);
      if (item.low === "and" && betweens) betweens--;
      else if (isCondition && !this.#isEmpty) this.#newLine(inner);

      this.#item(item, this.#level);

      const isListed = inQuery ? breaksAtCommas : !clause && level > 0;
      if (item.value === "," && isListed) at = this.#nextLine(items, at + 1, inner) - 1;
    }
  }

  // Outside a query, only some words start one: in CREATE TABLE, for example, ON and SET do not.
  #mayStartClause(item, at, inQuery) {
    if (item.open || !item.low) return false;
    return inQuery || /^(select|with|merge)$/.test(item.low) || (at === 0 && startsQuery(item));
  }
}

// Whether the clause that starts at a place has more than one thing in its list.
function hasSeveral(items, at) {
  for (; at < items.length && !clauseAt(items, at, true); at++) {
    if (items[at].value === ",") return true;
    if (items[at].value === ";" || isEnd(items[at])) return false;
  }
  return false;
}
