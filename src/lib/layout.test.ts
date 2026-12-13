import { describe, expect, it } from "vitest"
import { ARCS, placeDots, type DotSeed } from "#/lib/layout"

const seeds: DotSeed[] = [
  { key: "a", name: "Alpha", ringIndex: 0, corner: "tr" },
  { key: "b", name: "Beta", ringIndex: 0, corner: "tr" },
  { key: "c", name: "Gamma", ringIndex: 2, corner: "tr" },
  { key: "d", name: "Delta", ringIndex: 3, corner: "tl" },
  { key: "e", name: "Epsilon", ringIndex: 1, corner: "bl" },
  { key: "f", name: "Zeta", ringIndex: 0, corner: "br" },
]

const options = { size: 900, radius: 320, dotRadius: 7.5 }

const bands = [
  [0.04, 0.46],
  [0.46, 0.64],
  [0.64, 0.81],
  [0.81, 0.98],
] as const

const normalise = (deg: number) => ((deg % 360) + 360) % 360

describe("placeDots", () => {
  it("keeps every dot inside its ring and quadrant", () => {
    const dots = placeDots(seeds, options)

    for (const dot of dots) {
      const band = bands[dot.ringIndex]!
      const share = dot.radius / 320
      expect(share).toBeGreaterThanOrEqual(band[0] - 0.001)
      expect(share).toBeLessThanOrEqual(band[1] + 0.001)

      const [start, end] = ARCS[dot.corner]
      const angle = normalise(dot.angle)
      expect(angle).toBeGreaterThanOrEqual(start)
      expect(angle).toBeLessThanOrEqual(end)
    }
  })

  it("separates dots by at least their diameter", () => {
    const dots = placeDots(seeds, options)
    for (let i = 0; i < dots.length; i += 1) {
      for (let j = i + 1; j < dots.length; j += 1) {
        const a = dots[i]!
        const b = dots[j]!
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(15)
      }
    }
  })

  it("is deterministic across builds", () => {
    expect(placeDots(seeds, options)).toEqual(placeDots(seeds, options))
  })

  it("fans a dense quadrant out instead of stacking it on one radial", () => {
    const dense: DotSeed[] = Array.from({ length: 24 }, (_, index) => ({
      key: `entry-${index}`,
      name: `Entry ${index}`,
      ringIndex: index % 4,
      corner: "bl" as const,
    }))
    const dots = placeDots(dense, options)
    const angles = new Set(dots.map((dot) => Math.round(dot.angle)))
    expect(angles.size).toBeGreaterThan(18)
  })

  it("keeps an 80-entry radar free of overlapping dots", () => {
    const corners = ["tl", "tr", "bl", "br"] as const
    const many: DotSeed[] = []
    let id = 0
    for (const corner of corners) {
      for (let ringIndex = 0; ringIndex < 4; ringIndex += 1) {
        for (let index = 0; index < 5; index += 1) {
          id += 1
          many.push({ key: `entry-${id}`, name: `Entry ${id}`, ringIndex, corner })
        }
      }
    }

    const dotRadius = 8.5
    const dots = placeDots(many, {
      size: 720,
      radius: 300,
      dotRadius,
      gap: 9,
      arcPadding: 11,
    })
    expect(dots).toHaveLength(80)

    for (let i = 0; i < dots.length; i += 1) {
      for (let j = i + 1; j < dots.length; j += 1) {
        const a = dots[i]!
        const b = dots[j]!
        const distance = Math.hypot(a.x - b.x, a.y - b.y)
        expect(distance).toBeGreaterThanOrEqual(dotRadius * 2)
      }
    }

    for (const dot of dots) {
      const band = bands[dot.ringIndex]!
      expect(dot.radius / 300).toBeGreaterThanOrEqual(band[0] - 0.002)
      expect(dot.radius / 300).toBeLessThanOrEqual(band[1] + 0.002)
      const [start, end] = ARCS[dot.corner]
      const angle = normalise(dot.angle)
      expect(angle).toBeGreaterThanOrEqual(start)
      expect(angle).toBeLessThanOrEqual(end)
    }
  })

  it("keeps dots out of reserved boxes", () => {
    const crowded: DotSeed[] = []
    for (let index = 0; index < 12; index += 1) {
      crowded.push({
        key: `assess-${index}`,
        name: `Assess ${index}`,
        ringIndex: 2,
        corner: index % 2 === 0 ? "tl" : "tr",
      })
    }
    const reserved = [{ x: 450 - 70, y: 180, width: 140, height: 33 }]
    const dots = placeDots(crowded, { ...options, reserved })
    for (const dot of dots) {
      const box = {
        x: dot.x - 7.5,
        y: dot.y - 7.5,
        width: 15,
        height: 15,
      }
      for (const area of reserved) {
        const overlaps =
          box.x < area.x + area.width &&
          area.x < box.x + box.width &&
          box.y < area.y + area.height &&
          area.y < box.y + box.height
        expect(overlaps).toBe(false)
      }
    }
  })
})
