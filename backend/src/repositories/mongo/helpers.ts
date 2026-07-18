/** Strip Mongo internals so results match the shared entity types exactly. */
export function clean<T>(doc: unknown): T {
  if (!doc) return doc as T;
  const { _id, __v, _dedupKey, ...rest } = doc as Record<string, unknown>;
  // Documents written by other portals (or externally) may lack our string `id`
  // field. Fall back to the Mongo `_id` so every entity has a stable identifier.
  if (rest.id == null && _id != null) {
    rest.id = typeof _id === 'string' ? _id : String(_id);
  }
  return rest as T;
}

export function cleanMany<T>(docs: unknown[]): T[] {
  return docs.map((d) => clean<T>(d));
}

/** Case-insensitive substring regex for search filters. */
export function searchRegex(term: string) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, 'i');
}

/** Case-insensitive EXACT match regex (anchored, value escaped). */
export function exactRegex(value: string) {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}$`, 'i');
}
