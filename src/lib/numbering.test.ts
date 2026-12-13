import { describe, expect, it } from "vitest"
import { numberEntries } from "#/lib/numbering"
import type { Entry, Quadrant, Ring } from "#/lib/radar-data"

const quadrants: Quadrant[] = [
  { id: "tooling", label: "DevEx & tooling", corner: "br" },
  { id: "languages", label: "Languages & runtimes", corner: "tl" },
  { id: "infrastructure", label: "Data & infrastructure", corner: "bl" },
  { id: "frameworks", label: "Frameworks & libraries", corner: "tr" },
]

const rings: Ring[] = [
  { id: "hold", label: "Hold", blurb: "Hold." },
  { id: "adopt", label: "Adopt", blurb: "Adopt." },
  { id: "assess", label: "Assess", blurb: "Assess." },
  { id: "trial", label: "Trial", blurb: "Trial." },
]

const entries: Entry[] = [
  { name: "Zulu", quadrant: "tooling", ring: "hold" },
  { name: "Alpha", quadrant: "languages", ring: "trial" },
  { name: "Bravo", quadrant: "languages", ring: "adopt" },
  { name: "Charlie", quadrant: "languages", ring: "adopt" },
  { name: "Delta", quadrant: "frameworks", ring: "assess" },
  { name: "Echo", quadrant: "infrastructure", ring: "adopt" },
  { name: "Foxtrot", quadrant: "frameworks", ring: "adopt" },
]

describe("numberEntries", () => {
  it("numbers by quadrant reading order, then ring, then name", () => {
    const numbered = numberEntries(entries, quadrants, rings)
    expect(numbered.map((item) => [item.id, item.entry.name])).toEqual([
      [1, "Bravo"],
      [2, "Charlie"],
      [3, "Alpha"],
      [4, "Foxtrot"],
      [5, "Delta"],
      [6, "Echo"],
      [7, "Zulu"],
    ])
  })

  it("covers every entry exactly once with unique ids", () => {
    const numbered = numberEntries(entries, quadrants, rings)
    expect(numbered).toHaveLength(entries.length)
    expect(new Set(numbered.map((item) => item.id)).size).toBe(entries.length)
    expect(new Set(numbered.map((item) => item.entry.name))).toEqual(
      new Set(entries.map((entry) => entry.name)),
    )
    expect(numbered.map((item) => item.id)).toEqual(
      Array.from({ length: entries.length }, (_, index) => index + 1),
    )
  })

  it("is deterministic", () => {
    expect(numberEntries(entries, quadrants, rings)).toEqual(
      numberEntries(entries, quadrants, rings),
    )
  })

  it("numbers 80 entries uniquely and covers them all", () => {
    const many: Entry[] = []
    const corners = ["tl", "tr", "bl", "br"] as const
    const ringIds = ["adopt", "trial", "assess", "hold"] as const
    let index = 0
    for (const corner of corners) {
      const quadrant = quadrants.find((item) => item.corner === corner)!
      for (const ring of ringIds) {
        for (let count = 0; count < 5; count += 1) {
          index += 1
          many.push({ name: `Entry ${String(index).padStart(2, "0")}`, quadrant: quadrant.id, ring })
        }
      }
    }

    const numbered = numberEntries(many, quadrants, rings)
    expect(numbered).toHaveLength(80)
    expect(numbered.map((item) => item.id)).toEqual(
      Array.from({ length: 80 }, (_, position) => position + 1),
    )
    expect(new Set(numbered.map((item) => item.entry.name)).size).toBe(80)
  })
})
