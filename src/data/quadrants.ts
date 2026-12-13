import type { Quadrant } from "#/lib/radar-data"

export const quadrants = [
  {
    id: "languages",
    label: "Languages & runtimes",
    corner: "tl",
    blurb: "Languages, runtimes and the query languages we write.",
  },
  {
    id: "frameworks",
    label: "Frameworks & libraries",
    corner: "tr",
    blurb: "Frameworks, libraries and the build tools around them.",
  },
  {
    id: "infrastructure",
    label: "Data & infrastructure",
    corner: "bl",
    blurb: "Data stores, hosting and the platform underneath.",
  },
  {
    id: "tooling",
    label: "DevEx & tooling",
    corner: "br",
    blurb: "What we build, test and operate with.",
  },
] as const satisfies readonly Quadrant[]

export type QuadrantId = (typeof quadrants)[number]["id"]
