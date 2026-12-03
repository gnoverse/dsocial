// A cache that a clear also protects from late writes: a value fetched before the clear (its generation is older) is
// not kept. Imports nothing, for Node's test runner.

export function createGenerationCache<K, V>() {
  const map = new Map<K, V>();
  let gen = 0;
  return {
    /** Take it before fetching; pass it to set. */
    generation: () => gen,
    has: (key: K) => map.has(key),
    get: (key: K) => map.get(key),
    set(key: K, value: V, fetchedAt: number) {
      if (fetchedAt === gen) map.set(key, value);
    },
    clear() {
      gen++;
      map.clear();
    },
  };
}
