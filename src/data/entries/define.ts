import type { RingId } from "#/data/rings"
import type { QuadrantId } from "#/data/quadrants"
import type { Entry } from "#/lib/radar-data"

/** An entry as written in a quadrant file: the quadrant comes from the file. */
export type EntryInput = Omit<Entry, "quadrant" | "ring"> & { ring: RingId }

/** Stamps one quadrant id onto a list of entries. */
export function entriesFor(quadrant: QuadrantId, entries: EntryInput[]): Entry[] {
  return entries.map((entry) => ({ ...entry, quadrant }))
}
