import { entriesFor } from "#/data/entries/define"

export const infrastructure = entriesFor("infrastructure", [
  {
    name: "Atlas DB",
    ring: "trial",
    url: "https://example.com/atlas-db",
    note: "Sample entry: why this is on the radar, in one or two sentences.",
    change: "up",
    since: "2026.01",
  },
])
