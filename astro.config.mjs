import { fileURLToPath } from "node:url"
import { defineConfig } from "astro/config"

// GitHub Pages serves a project repo at https://<user>.github.io/<repo>/.
// On GitHub Actions, GITHUB_REPOSITORY gives both parts, so a forked repo
// deploys correctly with no edits. Override with BASE_PATH=/ for a custom
// domain and SITE_URL for another origin.
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? "").split("/")
const base = process.env.BASE_PATH ?? (repo ? `/${repo}/` : "/")
const site = process.env.SITE_URL ?? (owner ? `https://${owner}.github.io` : undefined)

export default defineConfig({
  site,
  base,
  output: "static",
  build: { inlineStylesheets: "auto" },
  vite: {
    resolve: {
      alias: {
        "#/": fileURLToPath(new URL("./src/", import.meta.url)),
      },
    },
  },
})
