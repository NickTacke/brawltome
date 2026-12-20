/** A record's keys, typed as the record's key type instead of the plain strings `Object.keys` gives. */
export function keysOf<Key extends string>(record: Record<Key, unknown>): Key[] {
  return Object.keys(record).filter((key): key is Key => Object.hasOwn(record, key))
}
