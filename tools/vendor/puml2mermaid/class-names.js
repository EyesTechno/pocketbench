// Says which class or package a name is, as PlantUML does. The class Order of the package shop is not the one of the
// package bank, and a line to `Order` goes to the one of its own package, or to the only one that there is.

export class ClassNames {
  constructor() {
    this.separator = '.';
    // By their full names, such as `shop.Order`.
    this.classes = new Map();
    this.packages = new Set();
    // The full names of the classes and packages that are called the same.
    this.namesakes = new Map();
  }

  setSeparator(written) {
    this.separator = written.toLowerCase() === 'none' ? null : written;
  }

  /** `shop.Order` as its parts. */
  split(name) {
    return this.separator ? name.split(this.separator).filter(Boolean) : [name];
  }

  /**
   * Where a name is. `shop.Order<T>` is the class Order, with T, in the package shop.
   * @param around the path of the package where it is written
   */
  locate(written, around) {
    if (written.startsWith('"')) return this.placeOf(around, written.slice(1, -1));
    const [, plain, generic = ''] = written.match(/^([^<]*)(<.*>)?$/) ?? [null, written];
    const parts = this.split(plain);
    const isShort = parts.length < 2;
    const path = isShort ? around : this.pathOf(parts.slice(0, -1), around);
    const isAtRoot = this.separator && plain.startsWith(this.separator);
    return this.placeOf(isAtRoot ? parts.slice(0, -1) : path, parts.at(-1) ?? plain, { generic, isShort });
  }

  placeOf(path, name, { generic = '', isShort = true } = {}) {
    return { path, name, generic, isShort, fullName: this.fullNameOf(path, name) };
  }

  /** The path of a package. It starts in the package around it, or at the root if there is one with that name. */
  pathOf([first, ...others], around) {
    return this.packages.has(first) ? [first, ...others] : [...around, first, ...others];
  }

  /** Without a separator there is only one class with each name, in any package. */
  fullNameOf(path, name) {
    return this.separator ? [...path, name].join('.') : name;
  }

  /** The class in this place or, if the name has no package, the only one in the diagram that is called so. */
  findClass({ fullName, name, isShort }) {
    return this.classes.get(fullName) ?? (isShort ? this.classes.get(this.onlyNamesake(name)) : undefined);
  }

  isPackage({ fullName, name, isShort }, around) {
    if (this.classes.has(fullName)) return false;
    if (this.packages.has(fullName)) return true;
    return isShort && !around.includes(name) && this.packages.has(this.onlyNamesake(name));
  }

  onlyNamesake(name) {
    const fullNames = this.namesakes.get(name);
    return fullNames?.size === 1 ? [...fullNames][0] : undefined;
  }

  addClass({ path, name, fullName }, created) {
    this.addPackage(path);
    this.classes.set(fullName, created);
    this.addNamesake(name, fullName);
  }

  /** Adds the packages around it too. */
  addPackage(path) {
    path.forEach((name, index) => {
      const fullName = this.fullNameOf(path.slice(0, index), name);
      this.packages.add(fullName);
      this.addNamesake(name, fullName);
    });
  }

  addNamesake(name, fullName) {
    if (!this.namesakes.has(name)) this.namesakes.set(name, new Set());
    this.namesakes.get(name).add(fullName);
  }
}
