export type Corner = "tl" | "tr" | "br" | "bl"

export interface RingBand {
  /** Inner edge, 0..1 of the radar radius. */
  from: number
  /** Outer edge, 0..1 of the radar radius. */
  to: number
}

export interface DotSeed {
  key: string
  name: string
  /** 0 = innermost ring. */
  ringIndex: number
  corner: Corner
}

export interface PlacedDot extends DotSeed {
  x: number
  y: number
  /** Distance from the centre, in viewBox units. */
  radius: number
  /** Degrees, maths convention: 0 = right, 90 = up. */
  angle: number
}

export interface LayoutOptions {
  size?: number
  radius?: number
  dotRadius?: number
  /** Minimum space between two dot edges, in viewBox units. */
  gap?: number
  bands?: RingBand[]
  /** Space kept free at both ends of a quadrant's arc, in degrees. */
  arcPadding?: number
  /** Relaxation passes; more passes, more even spacing. */
  iterations?: number
  /** Boxes no dot may enter, e.g. ring watermarks. */
  reserved?: { x: number; y: number; width: number; height: number }[]
}

const DEFAULTS = {
  size: 900,
  radius: 320,
  dotRadius: 7.5,
  gap: 6,
  bands: [
    { from: 0.04, to: 0.46 },
    { from: 0.46, to: 0.64 },
    { from: 0.64, to: 0.81 },
    { from: 0.81, to: 0.98 },
  ],
  arcPadding: 3,
  iterations: 120,
  reserved: [],
} satisfies Required<LayoutOptions>

/** Outer edge of each ring as a share of the radar radius. Innermost first. */
export const RING_EDGES = [0.46, 0.64, 0.81, 0.98] as const

/** Quadrant arcs, clockwise from the top-right, each 90 degrees wide. */
export const ARCS: Record<Corner, readonly [number, number]> = {
  tr: [3, 87],
  tl: [93, 177],
  br: [273, 357],
  bl: [183, 267],
}

export function position(
  radius: number,
  angleDeg: number,
  centre = DEFAULTS.size / 2,
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180
  return { x: centre + radius * Math.cos(rad), y: centre - radius * Math.sin(rad) }
}

function normaliseAngle(deg: number): number {
  return ((deg % 360) + 360) % 360
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

/** Stable hash so every build places the same entry in the same spot. */
function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function random(seed: string): () => number {
  let a = hash(seed)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function placeDots(seeds: DotSeed[], options: LayoutOptions = {}): PlacedDot[] {
  const opts = { ...DEFAULTS, ...options }
  const centre = opts.size / 2
  const bands = opts.bands
  const seedsBySlot = new Map<string, DotSeed[]>()

  for (const seed of seeds) {
    const slot = `${seed.corner}:${seed.ringIndex}`
    const list = seedsBySlot.get(slot)
    if (list) list.push(seed)
    else seedsBySlot.set(slot, [seed])
  }

  const dots: PlacedDot[] = []
  const edgeInset = (opts.dotRadius * 2 + opts.gap) / 2
  const minDistance = opts.dotRadius * 2 + opts.gap
  const lastRing = bands.length - 1
  const limits = (ringIndex: number) => {
    const band = bands[ringIndex] ?? bands[lastRing]!
    return {
      min: band.from * opts.radius + (ringIndex === 0 ? 0 : edgeInset),
      max: band.to * opts.radius + (ringIndex === lastRing ? 0 : -edgeInset),
    }
  }

  // A ring slot further out has more arc to work with. Push a crowded cluster
  // outward until its arc can hold every dot, instead of piling the dots up
  // near the centre where labels have no room.
  const slotMin = new Map<string, number>()
  for (const [slot, list] of seedsBySlot) {
    const first = list[0]
    if (!first) continue
    const { min, max } = limits(first.ringIndex)
    const [arcStart, arcEnd] = ARCS[first.corner]
    const pad = Math.min(opts.arcPadding, (arcEnd - arcStart) / 2)
    const arcRad = ((arcEnd - arcStart - pad * 2) * Math.PI) / 180
    const fit = (list.length * minDistance) / Math.max(arcRad, 0.001)
    slotMin.set(slot, clamp(fit, min, max))
  }

  const clampToBand = (dot: PlacedDot): void => {
    const { min, max } = limits(dot.ringIndex)
    const floor = slotMin.get(`${dot.corner}:${dot.ringIndex}`) ?? min
    const [arcStart, arcEnd] = ARCS[dot.corner]
    const pad = Math.min(opts.arcPadding, (arcEnd - arcStart) / 2)
    const dx = dot.x - centre
    const dy = centre - dot.y
    const radius = clamp(Math.hypot(dx, dy), floor, max)
    const angle = clamp(
      normaliseAngle((Math.atan2(dy, dx) * 180) / Math.PI),
      arcStart + pad,
      arcEnd - pad,
    )
    const point = position(radius, angle, centre)
    dot.x = point.x
    dot.y = point.y
    dot.radius = radius
    dot.angle = angle
  }

  const dotBox = (x: number, y: number) => ({
    x: x - opts.dotRadius,
    y: y - opts.dotRadius,
    width: opts.dotRadius * 2,
    height: opts.dotRadius * 2,
  })
  const intersects = (
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
  ) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

  // Move a dot out of every reserved box with the shortest escape that clears
  // all of them. Vertical-only escapes can oscillate between two adjacent
  // watermark boxes, so horizontal escapes are considered too.
  const pushOutOfReserved = (dot: PlacedDot): boolean => {
    const touching = opts.reserved.filter((area) => intersects(dotBox(dot.x, dot.y), area))
    if (touching.length === 0) return false

    const candidates: { x: number; y: number; distance: number }[] = []
    for (const area of touching) {
      for (const point of [
        { x: area.x - opts.dotRadius - 0.5, y: dot.y },
        { x: area.x + area.width + opts.dotRadius + 0.5, y: dot.y },
        { x: dot.x, y: area.y - opts.dotRadius - 0.5 },
        { x: dot.x, y: area.y + area.height + opts.dotRadius + 0.5 },
      ]) {
        candidates.push({
          ...point,
          distance: Math.hypot(point.x - dot.x, point.y - dot.y),
        })
      }
    }

    const best = candidates
      .filter(
        (candidate) =>
          !opts.reserved.some((area) => intersects(dotBox(candidate.x, candidate.y), area)),
      )
      .sort((a, b) => a.distance - b.distance)[0]

    if (best) {
      dot.x = best.x
      dot.y = best.y
      return true
    }

    const area = touching[0]!
    const box = dotBox(dot.x, dot.y)
    const overlapX = Math.min(box.x + box.width, area.x + area.width) - Math.max(box.x, area.x)
    const overlapY = Math.min(box.y + box.height, area.y + area.height) - Math.max(box.y, area.y)
    if (overlapX < overlapY) {
      dot.x += (dot.x < area.x + area.width / 2 ? -1 : 1) * (overlapX + 0.5)
    } else {
      dot.y += (dot.y < area.y + area.height / 2 ? -1 : 1) * (overlapY + 0.5)
    }
    return true
  }

  const slots = [...seedsBySlot.entries()].sort(([a], [b]) => a.localeCompare(b))
  for (const [slot, list] of slots) {
    const sorted = [...list].sort((a, b) => a.key.localeCompare(b.key))
    const first = sorted[0]
    if (!first) continue
    const [arcStart, arcEnd] = ARCS[first.corner]
    const pad = Math.min(opts.arcPadding, (arcEnd - arcStart) / 2)
    const usable = arcEnd - arcStart - pad * 2
    const count = sorted.length

    sorted.forEach((seed, index) => {
      const t = count === 1 ? 0.5 : index / (count - 1)
      const spacing = count > 1 ? usable / (count - 1) : 0
      // Stagger and jitter the angle so rings do not line up as spokes.
      const stagger =
        (seed.ringIndex % 2 === 0 ? 0 : spacing / 2) +
        (random(`${seed.key}:angle`)() - 0.5) * spacing * 0.55
      const angle = clamp(arcStart + pad + usable * t + stagger, arcStart + pad, arcEnd - pad)
      const { max } = limits(seed.ringIndex)
      const floor = slotMin.get(slot) ?? limits(seed.ringIndex).min
      const jitter = random(seed.key)() * 2 - 1
      const radius = floor + (max - floor) / 2 + (jitter * (max - floor)) / 3
      const point = position(radius, angle, centre)
      dots.push({ ...seed, x: point.x, y: point.y, radius, angle })
    })
  }

  // Push overlapping dots apart, then pull them back inside their band and arc.
  for (let pass = 0; pass < opts.iterations; pass += 1) {
    let moved = false
    for (let i = 0; i < dots.length; i += 1) {
      for (let j = i + 1; j < dots.length; j += 1) {
        const a = dots[i]!
        const b = dots[j]!
        let dx = b.x - a.x
        let dy = b.y - a.y
        let distance = Math.hypot(dx, dy)
        if (distance >= minDistance) continue
        if (distance === 0) {
          dx = random(`${a.key}|${b.key}`)() - 0.5
          dy = random(`${b.key}|${a.key}`)() - 0.5
          distance = Math.hypot(dx, dy) || 1
        }
        const push = (minDistance - distance) / 2 + 0.01
        const ux = (dx / distance) * push
        const uy = (dy / distance) * push
        a.x -= ux
        a.y -= uy
        b.x += ux
        b.y += uy
        moved = true
      }
    }

    for (const dot of dots) {
      if (pushOutOfReserved(dot)) moved = true
    }

    for (const dot of dots) {
      clampToBand(dot)
    }
    if (!moved) break
  }

  // Reserved areas are non-negotiable: a late push may sit a dot outside its
  // band, so re-clamp first and resolve reserved overlaps again. The last
  // action is the push, which keeps watermarks and blips apart.
  for (let pass = 0; pass < 16; pass += 1) {
    for (const dot of dots) clampToBand(dot)
    let pushed = false
    for (const dot of dots) {
      if (pushOutOfReserved(dot)) pushed = true
    }
    if (!pushed) break
  }

  return dots
}
