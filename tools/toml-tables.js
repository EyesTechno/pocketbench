// The tables of a TOML file. How each one was made decides what can be added to it later:
//   header:   [a], and each of the tables of [[a]].
//   implicit: the "a" of [a.b], which can still have its own header.
//   dotted:   the "a" of a.b = 1.
//   inline:   { b = 1 }, which is complete.
//   list:     the list that holds the tables of [[a]].
import { newOrdered } from "./key-order.js";

export class TomlTables {
  #made = new WeakMap();

  constructor() {
    this.root = newOrdered();
  }

  #create(how) {
    const created = newOrdered();
    this.#made.set(created, how);
    return created;
  }

  // Undefined for what is not a table.
  #howWasMade(value) {
    return typeof value === "object" ? this.#made.get(value) : undefined;
  }

  #isTable(value) {
    return this.#howWasMade(value) !== undefined && !Array.isArray(value);
  }

  createInline() {
    return this.#create("inline");
  }

  // Nothing can be added to an inline table, at any level.
  close(table) {
    this.#made.set(table, "inline");
    for (const value of Object.values(table)) if (this.#isTable(value)) this.close(value);
  }

  // Puts the value of a.b.c in a table. Returns false if there is already something there.
  put(table, path, value) {
    let here = table;
    for (const part of path.slice(0, -1)) {
      if (!(part in here)) here[part] = this.#create("dotted");
      here = here[part];
      if (this.#howWasMade(here) !== "dotted") return false;
    }
    const last = path.at(-1);
    if (last in here) return false;
    here[last] = value;
    return true;
  }

  // The table of a header [a.b], or null if it is defined twice.
  open(path) {
    const parent = this.#findParent(path);
    if (!parent) return null;
    const last = path.at(-1);
    const old = parent[last];
    if (old === undefined) {
      parent[last] = this.#create("header");
    } else {
      if (this.#howWasMade(old) !== "implicit") return null;
      this.#made.set(old, "header");
    }
    return parent[last];
  }

  // The new table of a header [[a.b]], or null if it is defined as something else.
  openInList(path) {
    const parent = this.#findParent(path);
    if (!parent) return null;
    const last = path.at(-1);
    if (parent[last] === undefined) {
      parent[last] = [];
      this.#made.set(parent[last], "list");
    }
    const list = parent[last];
    if (this.#howWasMade(list) !== "list") return null;
    list.push(this.#create("header"));
    return list.at(-1);
  }

  #findParent(path) {
    let here = this.root;
    for (const part of path.slice(0, -1)) {
      if (!(part in here)) here[part] = this.#create("implicit");
      here = here[part];
      // In a list of tables, the last one goes on.
      if (this.#howWasMade(here) === "list") here = here.at(-1);
      if (!this.#isTable(here) || this.#howWasMade(here) === "inline") return null;
    }
    return here;
  }
}
