import { describe, expect, it } from "vitest"
import { radar } from "#/data"
import { slug, validateRadar, type RadarConfig } from "#/lib/radar-data"

const clone = (): RadarConfig => structuredClone(radar)

const withEntry = (): RadarConfig => {
  const config = clone()
  config.entries = [
    {
      name: "Example",
      quadrant: "infrastructure",
      ring: "adopt",
      url: "https://example.com",
    },
  ]
  return config
}

describe("validateRadar", () => {
  it("accepts the shipped radar", () => {
    expect(validateRadar(radar)).toEqual([])
  })

  it("requires exactly four rings", () => {
    const config = clone()
    config.rings = config.rings.slice(0, 3)
    expect(validateRadar(config).join()).toContain("Exactly 4 rings")
  })

  it("rejects an unknown ring", () => {
    const config = withEntry()
    config.entries[0]!.ring = "nope"
    expect(validateRadar(config).join()).toContain('unknown ring "nope"')
  })

  it("rejects duplicate entry names", () => {
    const config = withEntry()
    config.entries.push({ ...config.entries[0]!, name: `${config.entries[0]!.name}!` })
    expect(validateRadar(config).join()).toContain("Duplicate entry")
  })

  it("rejects non-http urls", () => {
    const config = withEntry()
    config.entries[0]!.url = "javascript:alert(1)"
    expect(validateRadar(config).join()).toContain("non-http(s)")
  })

  it("rejects invalid issue numbers", () => {
    const config = withEntry()
    config.entries[0]!.issue = 0
    expect(validateRadar(config).join()).toContain("invalid issue number")
    config.entries[0]!.issue = 42
    expect(validateRadar(config)).toEqual([])
  })

  it("rejects a corner used twice", () => {
    const config = clone()
    config.quadrants[1]!.corner = config.quadrants[0]!.corner
    expect(validateRadar(config).join()).toContain("is used twice")
  })
})

describe("slug", () => {
  it("makes stable, url-safe keys", () => {
    expect(slug("AWS SageMaker")).toBe("aws-sagemaker")
    expect(slug("C# / .NET")).toBe("c-net")
    expect(slug("  Über  nice ")).toBe("uber-nice")
  })
})
