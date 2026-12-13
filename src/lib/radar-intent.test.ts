import { describe, expect, it } from "vitest"
import { applyIntent, parseIssue, quadrantOfFile, readState, type RadarIntent } from "#/lib/radar-intent"

const RINGS = ["adopt", "trial", "assess", "hold"]
const QUADS = ["languages", "tooling"]

const files = (): Record<string, string> => ({
  languages: [
    `import { entriesFor } from "#/data/entries/define"`,
    ``,
    `export const languages = entriesFor("languages", [`,
    `  { name: "Go", ring: "adopt", url: "https://go.dev" },`,
    `  {`,
    `    name: "Blood",`,
    `    ring: "assess",`,
    `    url: "https://blood-lang.org/",`,
    `    note: "New language.",`,
    `    change: "new",`,
    `  },`,
    `])`,
    ``,
  ].join("\n"),
  tooling: [
    `import { entriesFor } from "#/data/entries/define"`,
    ``,
    `export const tooling = entriesFor("tooling", [])`,
    ``,
  ].join("\n"),
})

const body = (f: Record<string, string>): string =>
  Object.entries(f).map(([k, v]) => `### ${k}\n${v}`).join("\n\n")

const parse = (f: Record<string, string>) => parseIssue(body(f), readState(files()), RINGS, QUADS, 42)

const intent = (f: Record<string, string>): RadarIntent => {
  const r = parse(f)
  if (!("intent" in r)) throw new Error(r.errors.join("; "))
  return r.intent
}

const errors = (f: Record<string, string>): string[] => {
  const r = parse(f)
  if (!("errors" in r)) throw new Error("expected errors")
  return r.errors
}

describe("readState", () => {
  it("extracts entries with stamped quadrant", () => {
    const state = readState(files())
    expect(state.map((e) => `${e.quadrant}/${e.name}:${e.ring}:${e.change ?? "-"}`)).toEqual([
      "languages/Go:adopt:-",
      "languages/Blood:assess:new",
    ])
  })
})

describe("quadrantOfFile", () => {
  it("reads the stamped quadrant, even for an empty entries file", () => {
    expect(quadrantOfFile(files().tooling!)).toBe("tooling")
    expect(quadrantOfFile(files().languages!)).toBe("languages")
  })
})

describe("parseIssue", () => {
  it("add: parses all fields", () => {
    expect(intent({ Action: "add", Name: "Zig", Quadrant: "languages", Ring: "assess", URL: "https://ziglang.org", Note: "Fun.", Rationale: "Worth a look." })).toMatchObject({ kind: "add", name: "Zig", quadrant: "languages", ring: "assess", issue: 42 })
  })
  it("parses regardless of field order (URL first, as in the form)", () => {
    expect(intent({ URL: "https://ziglang.org", Action: "add", Name: "Zig", Quadrant: "languages", Ring: "trial", Rationale: "x" })).toMatchObject({ kind: "add", name: "Zig", url: "https://ziglang.org" })
  })
  it("add: rejects duplicate slug", () => {
    expect(errors({ Action: "add", Name: "Go!", Quadrant: "tooling", Ring: "trial", Rationale: "x" }).join()).toContain("already exists")
  })
  it("move: direction by ring order, slug-matched name", () => {
    expect(intent({ Action: "move", Name: "blood", Ring: "trial", Rationale: "Compiler shipped." })).toMatchObject({ kind: "move", name: "Blood", direction: "up", fromRing: "assess" })
    expect(intent({ Action: "move", Name: "Go", Ring: "hold", Rationale: "Pain." })).toMatchObject({ direction: "down" })
  })
  it("move: rejects same ring and unknown entry", () => {
    expect(errors({ Action: "move", Name: "Go", Ring: "adopt", Rationale: "x" }).join()).toContain("already in adopt")
    expect(errors({ Action: "move", Name: "Nope", Ring: "trial", Rationale: "x" }).join()).toContain("No existing entry")
  })
  it("rejects missing rationale, bad url, long note, bad ring", () => {
    const all = errors({ Action: "add", Name: "Zig", Quadrant: "languages", Ring: "soon", URL: "javascript:alert(1)", Note: "x".repeat(221) }).join(" ")
    expect(all).toContain("Rationale is required")
    expect(all).toContain("http(s)")
    expect(all).toContain("220")
    expect(all).toContain("Ring must be one of")
  })
  it("update: needs a changed value", () => {
    expect(errors({ Action: "update", Name: "Go", URL: "https://go.dev", Rationale: "x" }).join()).toContain("Nothing changes")
    expect(errors({ Action: "update", Name: "Go", Rationale: "x" }).join()).toContain("needs a new URL")
  })
})

describe("applyIntent", () => {
  it("add: appends one-liner with change=new, since=edition", () => {
    const out = applyIntent(files(), intent({ Action: "add", Name: "Zig", Quadrant: "languages", Ring: "assess", URL: "https://ziglang.org", Note: "Fun.", Rationale: "x" }), "2027.01")
    expect(out.languages).toContain(`{ name: "Zig", ring: "assess", url: "https://ziglang.org", note: "Fun.", change: "new", since: "2027.01", issue: 42 }`)
    expect(readState({ languages: out.languages! }).at(-1)?.name).toBe("Zig")
  })
  it("add: expands empty array", () => {
    const out = applyIntent(files(), { kind: "add", name: "mise", quadrant: "tooling", ring: "adopt", rationale: "x", issue: 7 }, "2027.01")
    expect(out.tooling).toContain(`entriesFor("tooling", [\n  { name: "mise", ring: "adopt", change: "new", since: "2027.01", issue: 7 },\n])`)
  })
  it("move up: rewrites ring, preserves change=new", () => {
    const out = applyIntent(files(), intent({ Action: "move", Name: "Blood", Ring: "trial", Rationale: "x" }), "2027.01")
    const blood = readState({ languages: out.languages! }).find((e) => e.name === "Blood")!
    expect(blood).toMatchObject({ ring: "trial", change: "new" })
  })
  it("move down existing: inserts change=down after ring, stamps issue unquoted", () => {
    const out = applyIntent(files(), intent({ Action: "move", Name: "Go", Ring: "trial", Rationale: "x" }), "2027.01")
    expect(out.languages).toContain(`{ name: "Go", ring: "trial", url: "https://go.dev", change: "down", issue: 42 }`)
    expect(readState({ languages: out.languages! }).find((e) => e.name === "Go")?.issue).toBe(42)
  })
  it("update: replaces url, inserts note", () => {
    const out = applyIntent(files(), intent({ Action: "update", Name: "Go", URL: "https://go.dev/new", Note: "Default.", Rationale: "x" }), "2027.01")
    expect(readState({ languages: out.languages! }).find((e) => e.name === "Go")).toMatchObject({ url: "https://go.dev/new", note: "Default.", issue: 42 })
  })
  it("remove: drops whole entry incl. multiline, keeps others parseable", () => {
    const out = applyIntent(files(), intent({ Action: "remove", Name: "Blood", Rationale: "Dead." }), "2027.01")
    expect(readState({ languages: out.languages! }).map((e) => e.name)).toEqual(["Go"])
    expect(out.languages).not.toContain("Blood")
  })
  it("remove: only entry collapses to []", () => {
    const f = files()
    f.tooling = applyIntent(f, { kind: "add", name: "mise", quadrant: "tooling", ring: "adopt", rationale: "x", issue: 7 }, "2027.01").tooling!
    const out = applyIntent({ tooling: f.tooling }, { kind: "remove", name: "mise", quadrant: "tooling", fromRing: "adopt", rationale: "x", issue: 9 }, "2027.01")
    expect(out.tooling).toContain(`entriesFor("tooling", [])`)
  })
})
