# Tech Radar Template

A static tech radar page: four quadrants, four rings, one numbered blip per
entry. Search, deep links, detail panel and a print sheet included.

## Use this template

1. On GitHub, click **Use this template → Create a new repository**.
2. Clone your new repo, then:
   ```bash
   bun install
   bun run dev
   ```
3. Edit the content in `src/data/` (see below) and push to `main`.
4. In your repo settings, enable **Pages → Source: GitHub Actions**. The
   deploy workflow builds and publishes `dist/` — the site URL and base path
   are derived from the repo name automatically, no config edits needed.
5. Also in your repo settings, under **Actions → General → Workflow
   permissions**, enable **Allow GitHub Actions to create and approve pull
   requests**. Without it, the radar issue workflow can push its branch but
   cannot open the PR. This is a per-repository setting — it is not copied
   when a repo is created from this template.

`bun run test` checks numbering, layout and data. `bun run build` writes the
static site to `dist/`.

## Edit the radar

Content is one module per concern in `src/data/` — this is the only part you
need to touch:

- `meta.ts` — title, edition, intro
- `rings.ts` — the four rings, innermost first. Keep the ids (`adopt`,
  `trial`, `assess`, `hold`); change labels and blurbs freely. Ids drive the
  colours and the numbering order.
- `quadrants.ts` — the four quadrants and their corners (`tl`, `tr`, `bl`,
  `br`). Rename labels and ids; if you rename an id, rename its entry file
  usage in `src/data/index.ts` too.
- `entries/languages.ts`, `entries/frameworks.ts`, `entries/infrastructure.ts`,
  `entries/tooling.ts` — one file per quadrant (add/remove files to match
  your quadrant ids, and update `index.ts` accordingly)
- `index.ts` — composition root, no content of its own

Each quadrant file calls `entriesFor(quadrant, [...])`, so the quadrant is
stated once and a ring typo fails the type check:

```ts
import { entriesFor } from "#/data/entries/define"

export const infrastructure = entriesFor("infrastructure", [
  {
    name: "PostgreSQL",
    ring: "trial",
    url: "https://www.postgresql.org",
    note: "Default database.",
    change: "up",
    since: "2026.01",
  },
])
```

An entry has these fields:

- `name`: unique across the radar, compared by slug
- `ring`: must match a ring id
- `url`: `http(s)` only
- `note`: up to 220 characters
- `change`: `"up"`, `"down"` or `"new"`; picks the blip shape
- `since`: first edition the entry appeared in

`validateRadar` rejects a radar unless it has:

- exactly four rings, innermost first
- exactly four quadrants, one per corner, with no duplicate ids
- unique entry names
- known ring and quadrant ids
- `http(s)` URLs only
- notes of 220 characters or fewer

The page calls `validateRadar` while building, so a broken entry fails the
build instead of shipping.

## Numbering and placement

Ids follow quadrant reading order (top-left, top-right, bottom-left,
bottom-right), then ring (Adopt, Trial, Assess, Hold), then name. Blips are
circles; `change` swaps in an up triangle for moved in, a down triangle for
moved out and a diamond for new.

Placement is deterministic: the same name keeps its spot between builds, and
dots are pushed apart so they never overlap.

## Deploy elsewhere

Any static host works: `bun run build` outputs `dist/`. For a custom domain
or a non-GitHub origin set `BASE_PATH=/` and/or `SITE_URL=https://your-origin`
in the environment (see `astro.config.mjs`).

## Files

- `src/lib/numbering.ts` — sequential ids in reading order
- `src/lib/layout.ts` — ring and quadrant geometry, deterministic dot placement
- `src/lib/radar-data.ts` — types, slug, validation
- `src/components/RadarPage.astro` — the full page: shell, styles, print sheet
- `src/components/Radar.astro` — the numbered blips
- `src/components/Directory.astro` — one quadrant's flanking directory
- `src/scripts/radar.ts` — highlight, detail dialog, search, deep links
- `src/pages/index.astro` — thin entry point: feeds `src/data/` into `RadarPage`
- `src/data/` — content and the composition root; the part you edit

`#/*` resolves to `src/*` in `package.json`, `tsconfig.json`,
`astro.config.mjs` and `vitest.config.ts`.

## Print

A print stylesheet forces a light A4 landscape sheet, even from dark mode:
title, directories, radar, and a "How to read" note with the ring meanings.
The note stays hidden on screen.

## License

MIT — see `LICENSE`.
