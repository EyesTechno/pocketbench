// What ends a command for the program that sends it to the database: the database never sees it.

// GO in SQL Server, / in Oracle and DELIMITER in MySQL have to be alone on a line.
const ALONE = /^(?:go(?:[ \t]+\d+)?|\/|delimiter[ \t]+\S+)(?=[ \t]*(?:--[^\n]*)?(?:\r?\n|$))/i;

// A command of psql or of the MySQL client goes up to the end of its line: \connect sales, \gset, \G
const OF_CLIENT = /^\\[a-z!?](?:[^\n]*[^\s])?/i;

// Finds these ends while the SQL is read from start to end, because DELIMITER changes the ones that follow.
export class Ends {
  #delimiter = "";
  #depth = 0;

  // The end that is at the start of a text, or undefined. `line` says if a line starts there.
  read(text, line) {
    if (this.#delimiter && text.startsWith(this.#delimiter)) return this.#delimiter;
    if (text.startsWith("\\")) return OF_CLIENT.exec(text)?.[0];
    // Inside parentheses, a / on its own line is a division.
    if (!line || this.#depth > 0) return undefined;
    const [end] = ALONE.exec(text) ?? [];
    if (/^delimiter/i.test(end)) this.#delimiter = end.split(/\s+/)[1].replace(/^;$/, "");
    return end;
  }

  // Cuts a piece where an end starts, as in the word END$$.
  cut(piece) {
    if (piece === "(") this.#depth++;
    if (piece === ")") this.#depth--;
    const at = this.#delimiter ? piece.indexOf(this.#delimiter) : -1;
    return at > 0 ? piece.slice(0, at) : piece;
  }
}
