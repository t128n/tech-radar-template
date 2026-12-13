import type { Corner } from "#/lib/layout"

export interface Ring {
  /** Stable id, used in `data-ring` and deep links. */
  id: string
  label: string
  /** One line shown in the legend and the detail panel. */
  blurb: string
}

export interface Quadrant {
  id: string
  label: string
  corner: Corner
  blurb?: string
}

export interface Entry {
  name: string
  /** Must match a `Quadrant.id`. */
  quadrant: string
  /** Must match a `Ring.id`. */
  ring: string
  url?: string
  /** One or two sentences for the detail panel. */
  note?: string
  /** Change since the last edition. */
  change?: "up" | "down" | "new"
  /** First edition this entry appeared in. */
  since?: string
  /** GitHub issue that last added/moved/updated this entry; clicking links to it. */
  issue?: number
}

export interface RadarConfig {
  title: string
  edition: string
  intro?: string
  quadrants: Quadrant[]
  /** Innermost ring first. */
  rings: Ring[]
  entries: Entry[]
}

export function slug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

const isHttp = (url: string): boolean => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

/** Returns human-readable problems; the page refuses to build when non-empty. */
export function validateRadar(config: RadarConfig): string[] {
  const problems: string[] = []
  const corners = new Set<Corner>()
  const ringIds = new Set<string>()
  const quadrantIds = new Set<string>()

  if (config.rings.length !== 4) {
    problems.push("Exactly 4 rings are required.")
  }
  if (config.quadrants.length !== 4) {
    problems.push("Exactly 4 quadrants are required, one per corner.")
  }

  for (const ring of config.rings) {
    if (ringIds.has(ring.id)) problems.push(`Duplicate ring id "${ring.id}".`)
    ringIds.add(ring.id)
  }

  for (const quadrant of config.quadrants) {
    if (quadrantIds.has(quadrant.id)) {
      problems.push(`Duplicate quadrant id "${quadrant.id}".`)
    }
    quadrantIds.add(quadrant.id)
    if (corners.has(quadrant.corner)) {
      problems.push(`Corner "${quadrant.corner}" is used twice.`)
    }
    corners.add(quadrant.corner)
  }

  const seen = new Map<string, string>()
  for (const entry of config.entries) {
    if (!entry.name.trim()) problems.push("An entry has an empty name.")
    const key = slug(entry.name)
    const previous = seen.get(key)
    if (previous !== undefined) {
      problems.push(`Duplicate entry "${entry.name}" (also "${previous}").`)
    }
    seen.set(key, entry.name)
    if (!ringIds.has(entry.ring)) {
      problems.push(`"${entry.name}" uses unknown ring "${entry.ring}".`)
    }
    if (!quadrantIds.has(entry.quadrant)) {
      problems.push(`"${entry.name}" uses unknown quadrant "${entry.quadrant}".`)
    }
    if (entry.url !== undefined && !isHttp(entry.url)) {
      problems.push(`"${entry.name}" has a non-http(s) url: ${entry.url}`)
    }
    if (entry.note !== undefined && entry.note.length > 220) {
      problems.push(`"${entry.name}" note is longer than 220 characters.`)
    }
    if (entry.issue !== undefined && (!Number.isInteger(entry.issue) || entry.issue < 1)) {
      problems.push(`"${entry.name}" has an invalid issue number: ${entry.issue}`)
    }
  }

  return problems
}
