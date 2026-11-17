/** A fresh unique id for something the user adds, like "a-3f2c...". */
export function newId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  return `${prefix}-${random}`
}
