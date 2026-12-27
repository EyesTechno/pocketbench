// JavaScript moves keys such as "10" or "2" to the front of an object, from low to high. In the text they can be
// anywhere, and in a CSV made of years or a sorted JSON that order matters.

// The object with these names and values, a Map, in the order of the Map also when it is written or listed.
export function ordered(map) {
  const plain = Object.fromEntries(map);
  const names = [...map.keys()];
  const isInOrder = Object.keys(plain).every((name, i) => name === names[i]);
  return isInOrder ? plain : new Proxy(plain, { ownKeys: () => names });
}

// An empty object without prototype that keeps its names in the order in which they are added.
export function newOrdered() {
  const names = new Set();
  return new Proxy(Object.create(null), {
    ownKeys: () => [...names],
    defineProperty(target, name, description) {
      names.add(name);
      return Reflect.defineProperty(target, name, description);
    },
  });
}
