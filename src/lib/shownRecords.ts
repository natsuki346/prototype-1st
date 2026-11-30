// Which records a no-photo lookup logs as shown.

/** The list can be long, so only the first ones are logged. */
const MAX_LISTED = 10;

/**
 * Ids of the top listed records, in the order shown. A chosen record from further down
 * is added at the end: it was seen, so a chosen record is always among the shown ones.
 */
export function listedIds(listed: { id: string }[], chosenId?: string): string[] {
  const ids = listed.slice(0, MAX_LISTED).map(r => r.id);
  return chosenId && !ids.includes(chosenId) ? [...ids, chosenId] : ids;
}
