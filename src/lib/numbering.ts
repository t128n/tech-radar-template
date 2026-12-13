import type { Entry, Quadrant, Ring } from "#/lib/radar-data"

/** Reading order for quadrants: top-left, top-right, bottom-left, bottom-right. */
export const QUADRANT_ORDER = ["tl", "tr", "bl", "br"] as const

/** Ring order used by directories and numbering: innermost first. */
export const RING_ORDER = ["adopt", "trial", "assess", "hold"] as const

export interface NumberedEntry {
  /** 1-based position in reading order. */
  id: number
  entry: Entry
  quadrant: Quadrant
  ring: Ring
}

/**
 * Assigns stable 1..N ids: quadrants in reading order, then rings innermost
 * first, then name. The radar and the directories both use this order.
 */
export function numberEntries(
  entries: Entry[],
  quadrants: Quadrant[],
  rings: Ring[],
): NumberedEntry[] {
  const quadrantRank = new Map<string, number>()
  for (const quadrant of quadrants) {
    const rank = QUADRANT_ORDER.indexOf(quadrant.corner as (typeof QUADRANT_ORDER)[number])
    quadrantRank.set(quadrant.id, rank === -1 ? QUADRANT_ORDER.length : rank)
  }

  const ringRank = new Map<string, number>()
  for (const ring of rings) {
    const rank = RING_ORDER.indexOf(ring.id as (typeof RING_ORDER)[number])
    ringRank.set(ring.id, rank === -1 ? RING_ORDER.length : rank)
  }

  const quadrantById = new Map(quadrants.map((quadrant) => [quadrant.id, quadrant]))
  const ringById = new Map(rings.map((ring) => [ring.id, ring]))

  const ordered = [...entries].sort((a, b) => {
    const quadrantA = quadrantRank.get(a.quadrant) ?? QUADRANT_ORDER.length
    const quadrantB = quadrantRank.get(b.quadrant) ?? QUADRANT_ORDER.length
    if (quadrantA !== quadrantB) return quadrantA - quadrantB

    const ringA = ringRank.get(a.ring) ?? RING_ORDER.length
    const ringB = ringRank.get(b.ring) ?? RING_ORDER.length
    if (ringA !== ringB) return ringA - ringB

    return a.name.localeCompare(b.name)
  })

  const resolved = ordered.flatMap((entry) => {
    const quadrant = quadrantById.get(entry.quadrant)
    const ring = ringById.get(entry.ring)
    if (!quadrant || !ring) return []
    return [{ entry, quadrant, ring }]
  })

  return resolved.map((item, index) => ({ id: index + 1, ...item }))
}
