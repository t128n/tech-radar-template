import { frameworks } from "#/data/entries/frameworks"
import { infrastructure } from "#/data/entries/infrastructure"
import { languages } from "#/data/entries/languages"
import { tooling } from "#/data/entries/tooling"
import { meta } from "#/data/meta"
import { quadrants } from "#/data/quadrants"
import { rings } from "#/data/rings"
import type { RadarConfig } from "#/lib/radar-data"

/** Composition root: content lives in the modules above. */
export const radar: RadarConfig = {
  ...meta,
  rings: [...rings],
  quadrants: [...quadrants],
  entries: [...languages, ...frameworks, ...infrastructure, ...tooling],
}
