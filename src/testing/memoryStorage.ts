// Test helper: an in-memory stand-in for localStorage. Used only by tests.
// `broken` makes every read and write throw, like a blocked or full storage.
export function memoryStorage(initial: Record<string, string> = {}, broken = false): Storage {
  const map = new Map(Object.entries(initial))
  const guard = () => {
    if (broken) throw new Error('storage unavailable')
  }
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => {
      guard()
      return map.get(key) ?? null
    },
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => {
      guard()
      map.set(key, value)
    },
  }
}
