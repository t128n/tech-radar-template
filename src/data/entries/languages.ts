import { entriesFor } from "#/data/entries/define"

// Replace these sample entries with your own. The quadrant id is stamped by entriesFor.
export const languages = entriesFor("languages", [
  { name: "Nova", ring: "adopt", url: "https://example.com/nova" },
  {
    name: "Quill",
    ring: "trial",
    url: "https://example.com/quill",
    note: "Sample entry: one or two sentences for the detail panel.",
    change: "new",
    since: "2026.01",
  },
])
