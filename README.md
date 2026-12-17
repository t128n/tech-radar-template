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
- `issue`: GitHub issue that last added/moved/updated it (set by automation);
  clicking the entry opens that issue instead of the detail dialog

`validateRadar` rejects a radar unless it has:

- exactly four rings, innermost first
- exactly four quadrants, one per corner, with no duplicate ids
- unique entry names
- known ring and quadrant ids
- `http(s)` URLs only
- notes of 220 characters or fewer

The page calls `validateRadar` while building, so a broken entry fails the
build instead of shipping.

## Propose a change (GitOps)

Radar state lives in `src/data/` on `main`. Change it by proposal, not by
direct edit — this gives every add/move/update/remove a papertrail
(issue rationale → PR diff → merge):

1. One-time setup in your repo settings: create labels `radar` and
   `radar-approved` (labels don't travel from a template). If you renamed
   quadrant ids, update the Quadrant dropdown options in
   `.github/ISSUE_TEMPLATE/radar.yml` to match.
2. Open a "Radar change" issue (title prefilled `radar: ` — complete it):
   URL, action (add/move/update/remove), name, quadrant/ring as applicable,
   note, and rationale.
3. A maintainer adds the `radar-approved` label.
   `.github/workflows/radar-pr.yml` reconciles the issue into a PR on branch
   `radar/<issue>` — pure logic in `src/lib/radar-intent.ts`, I/O in
   `.github/scripts/apply.ts`. Quadrant entry files are discovered from
   `src/data/entries/`, so renamed/added quadrants need no workflow edits.
   Invalid requests get an error comment on the issue, no PR.
4. The workflow runs `bun run test` + `bun run build` before pushing (PRs
   made with `GITHUB_TOKEN` don't trigger `ci.yml`, so validation happens
   in-job). Review and merge the PR; merging closes the issue and the deploy
   workflow publishes.
5. Re-applying the `radar-approved` label after editing the issue regenerates
   the PR from `main`. Once merged or closed, re-runs are no-ops.

`add` sets `change: "new"` and `since` to the current edition in `meta.ts`;
`move` derives `change: "up"/"down"` from ring order (preserving `"new"`
within the same edition). Every applied change stamps `issue` with the
proposing issue number — on the published page, clicking such an entry opens
that issue (the papertrail); entries without one open the detail dialog as
before. Issue links are derived from the GitHub Pages site URL, so they work
when deployed via the included workflow.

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
- `src/lib/radar-intent.ts` — issue → typed intent → entry-file edits (pure core)
- `.github/scripts/apply.ts` — reconciler shell: issue event JSON → PR branch content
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
