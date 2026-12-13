import ts from "typescript"
import { slug } from "#/lib/radar-data"

export interface ParsedEntry {
  name: string
  quadrant: string
  ring: string
  url?: string
  note?: string
  change?: string
  since?: string
  issue?: number
}

export type RadarIntent =
  | { kind: "add"; name: string; quadrant: string; ring: string; url?: string; note?: string; rationale: string; issue: number }
  | { kind: "move"; name: string; quadrant: string; fromRing: string; toRing: string; direction: "up" | "down"; rationale: string; issue: number }
  | { kind: "remove"; name: string; quadrant: string; fromRing: string; rationale: string; issue: number }
  | { kind: "update"; name: string; quadrant: string; fromRing: string; url?: string; note?: string; rationale: string; issue: number }

export type ParseResult = { intent: RadarIntent } | { errors: string[] }

const NOTE_MAX = 220

interface LocatedEntry {
  entry: ParsedEntry
  obj: ts.ObjectLiteralExpression
  array: ts.ArrayLiteralExpression
}

interface LocatedFile {
  text: string
  source: ts.SourceFile
  quadrant: string
  array: ts.ArrayLiteralExpression
  entries: LocatedEntry[]
}

const isHttp = (url: string): boolean => {
  try {
    const p = new URL(url)
    return p.protocol === "http:" || p.protocol === "https:"
  } catch {
    return false
  }
}

const literal = (node: ts.Node | undefined): string | undefined =>
  node !== undefined && ts.isStringLiteralLike(node) ? node.text : undefined

const numeric = (node: ts.Node | undefined): number | undefined =>
  node !== undefined && ts.isNumericLiteral(node) ? Number(node.text) : undefined

function locateFile(text: string): LocatedFile {
  const source = ts.createSourceFile("entries.ts", text, ts.ScriptTarget.Latest, true)
  let quadrant = ""
  let array: ts.ArrayLiteralExpression | undefined
  const visit = (node: ts.Node): void => {
    if (array === undefined && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "entriesFor") {
      quadrant = literal(node.arguments[0]) ?? ""
      const arg = node.arguments[1]
      if (arg !== undefined && ts.isArrayLiteralExpression(arg)) array = arg
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  if (array === undefined) throw new Error("entriesFor(...) call with an array literal not found")
  const found: ts.ArrayLiteralExpression = array
  const entries: LocatedEntry[] = found.elements.map((el) => {
    if (!ts.isObjectLiteralExpression(el)) throw new Error("non-object entry in array literal")
    const props = new Map<string, ts.Node>()
    for (const p of el.properties) {
      if (ts.isPropertyAssignment(p)) props.set(p.name.getText(source), p.initializer)
    }
    const name = literal(props.get("name")) ?? ""
    return {
      obj: el,
      array: found,
      entry: {
        name,
        quadrant,
        ring: literal(props.get("ring")) ?? "",
        url: literal(props.get("url")),
        note: literal(props.get("note")),
        change: literal(props.get("change")),
        since: literal(props.get("since")),
        issue: numeric(props.get("issue")),
      },
    }
  })
  return { text, source, quadrant, array: found, entries }
}

/** Quadrant id stamped by a quadrant file's `entriesFor(...)` call. */
export const quadrantOfFile = (text: string): string => locateFile(text).quadrant

/** Parse every quadrant file (`Record<quadrantId, fileText>`) into entries. */
export function readState(files: Record<string, string>): ParsedEntry[] {
  return Object.values(files).flatMap((text) => locateFile(text).entries.map((e) => e.entry))
}

const sections = (body: string): Map<string, string> => {
  const map = new Map<string, string>()
  const parts = body.split(/^###\s+/m).slice(1)
  for (const part of parts) {
    const nl = part.indexOf("\n")
    const head = (nl === -1 ? part : part.slice(0, nl)).trim().toLowerCase()
    const val = nl === -1 ? "" : part.slice(nl + 1).trim()
    map.set(head, val === "_No response_" ? "" : val)
  }
  return map
}

const firstLine = (v: string | undefined): string => (v ?? "").split("\n")[0]!.trim()

/** Parse a GitHub issue-form body into a typed intent, validated against current state. */
export function parseIssue(body: string, state: ParsedEntry[], rings: readonly string[], quadrants: readonly string[], issueNumber: number): ParseResult {
  const s = sections(body)
  const errors: string[] = []
  const action = firstLine(s.get("action")).toLowerCase()
  const name = firstLine(s.get("name"))
  const quadrantRaw = firstLine(s.get("quadrant")).toLowerCase()
  const quadrant = quadrantRaw.startsWith("n/a") ? "" : quadrantRaw
  const ringRaw = firstLine(s.get("ring")).toLowerCase()
  const ring = ringRaw.startsWith("n/a") ? "" : ringRaw
  const url = firstLine(s.get("url")) || undefined
  const note = (s.get("note") ?? "").trim() || undefined
  const rationale = (s.get("rationale") ?? "").trim()

  if (!["add", "move", "remove", "update"].includes(action)) errors.push(`Action must be one of add/move/remove/update, got "${action || "(empty)"}".`)
  if (!name) errors.push("Name is required.")
  if (!rationale) errors.push("Rationale is required — it is the decision record linked from the PR.")
  if (url !== undefined && !isHttp(url)) errors.push(`URL must be http(s): ${url}`)
  if (note !== undefined && note.length > NOTE_MAX) errors.push(`Note is ${note.length} characters, max ${NOTE_MAX}.`)

  const existing = name ? state.find((e) => slug(e.name) === slug(name)) : undefined

  if (action === "add") {
    if (!quadrants.includes(quadrant)) errors.push(`Quadrant must be one of ${quadrants.join(", ")}.`)
    if (!rings.includes(ring)) errors.push(`Ring must be one of ${rings.join(", ")}.`)
    if (existing !== undefined) errors.push(`"${name}" already exists in ${existing.quadrant} (${existing.ring}). Use move/update instead.`)
  } else if (action === "move" || action === "remove" || action === "update") {
    if (existing === undefined && name) errors.push(`No existing entry matches "${name}" (matched by slug).`)
  }
  if (action === "move") {
    if (!rings.includes(ring)) errors.push(`Target ring must be one of ${rings.join(", ")}.`)
    if (existing !== undefined && ring === existing.ring) errors.push(`"${existing.name}" is already in ${ring}.`)
  }
  if (action === "update" && existing !== undefined) {
    if (url === undefined && note === undefined) errors.push("Update needs a new URL and/or Note.")
    else if ((url === undefined || url === existing.url) && (note === undefined || note === existing.note)) errors.push("Nothing changes: provided values already match.")
  }
  if (errors.length > 0 || existing === undefined && action !== "add") return { errors: errors.length > 0 ? errors : ["Invalid intent."] }
  if (action === "add") return { intent: { kind: "add", name, quadrant, ring, url, note, rationale, issue: issueNumber } }
  if (action === "move") {
    const from = rings.indexOf(existing!.ring)
    const to = rings.indexOf(ring)
    return { intent: { kind: "move", name: existing!.name, quadrant: existing!.quadrant, fromRing: existing!.ring, toRing: ring, direction: to < from ? "up" : "down", rationale, issue: issueNumber } }
  }
  if (action === "remove") return { intent: { kind: "remove", name: existing!.name, quadrant: existing!.quadrant, fromRing: existing!.ring, rationale, issue: issueNumber } }
  return { intent: { kind: "update", name: existing!.name, quadrant: existing!.quadrant, fromRing: existing!.ring, url, note, rationale, issue: issueNumber } }
}

interface Edit { start: number; end: number; text: string }

const applyEdits = (text: string, edits: Edit[]): string =>
  edits
    .map((e, i) => ({ ...e, i }))
    .sort((a, b) => b.start - a.start || b.i - a.i)
    .reduce((acc, e) => acc.slice(0, e.start) + e.text + acc.slice(e.end), text)

const propNode = (obj: ts.ObjectLiteralExpression, source: ts.SourceFile, name: string): ts.PropertyAssignment | undefined =>
  obj.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText(source) === name)

function setProp(edits: Edit[], file: LocatedFile, obj: ts.ObjectLiteralExpression, name: string, value: string, after: string[], raw = false): void {
  const format = (v: string): string => (raw ? v : JSON.stringify(v))
  const existing = propNode(obj, file.source, name)
  if (existing !== undefined) {
    edits.push({ start: existing.initializer.getStart(file.source), end: existing.initializer.getEnd(), text: format(value) })
    return
  }
  const anchor = after.map((a) => propNode(obj, file.source, a)).find((p) => p !== undefined) ?? propNode(obj, file.source, "name")
  const insert = `${name}: ${format(value)}`
  if (anchor !== undefined) edits.push({ start: anchor.getEnd(), end: anchor.getEnd(), text: `, ${insert}` })
  else edits.push({ start: obj.getEnd() - 1, end: obj.getEnd() - 1, text: obj.properties.length > 0 ? `, ${insert} ` : `${insert}` })
}

const formatEntry = (e: { name: string; ring: string; url?: string; note?: string; change: string; since: string; issue: number }): string =>
  `{ ${[`name: ${JSON.stringify(e.name)}`, `ring: ${JSON.stringify(e.ring)}`, ...(e.url ? [`url: ${JSON.stringify(e.url)}`] : []), ...(e.note ? [`note: ${JSON.stringify(e.note)}`] : []), `change: ${JSON.stringify(e.change)}`, `since: ${JSON.stringify(e.since)}`, `issue: ${e.issue}`].join(", ")} }`

/** Apply intent to quadrant file texts. Returns only changed files (`quadrant -> newText`). */
export function applyIntent(files: Record<string, string>, intent: RadarIntent, edition: string): Record<string, string> {
  const changed: Record<string, string> = {}
  if (intent.kind === "add") {
    const text = files[intent.quadrant]
    if (text === undefined) throw new Error(`unknown quadrant ${intent.quadrant}`)
    const file = locateFile(text)
    const body = formatEntry({ name: intent.name, ring: intent.ring, url: intent.url, note: intent.note, change: "new", since: edition, issue: intent.issue })
    const edits: Edit[] = []
    const last = file.array.elements[file.array.elements.length - 1]
    if (last === undefined) {
      edits.push({ start: file.array.getStart(file.source), end: file.array.getEnd(), text: `[\n  ${body},\n]` })
    } else {
      const lineStart = text.lastIndexOf("\n", last.getStart(file.source)) + 1
      const indent = text.slice(lineStart, last.getStart(file.source))
      edits.push({ start: last.getEnd(), end: last.getEnd(), text: `,\n${indent}${body}` })
    }
    changed[intent.quadrant] = applyEdits(text, edits)
    return changed
  }

  const text = files[intent.quadrant]
  if (text === undefined) throw new Error(`unknown quadrant ${intent.quadrant}`)
  const file = locateFile(text)
  const target = file.entries.find((e) => slug(e.entry.name) === slug(intent.name))
  if (target === undefined) throw new Error(`entry ${intent.name} not found in ${intent.quadrant}`)
  const edits: Edit[] = []

  if (intent.kind === "remove") {
    if (file.array.elements.length === 1) {
      edits.push({ start: file.array.getStart(file.source), end: file.array.getEnd(), text: "[]" })
    } else {
      const start = text.lastIndexOf("\n", target.obj.getStart(file.source)) + 1
      let end = target.obj.getEnd()
      while (text[end] === " " || text[end] === "\t") end++
      if (text[end] === ",") end++
      if (text[end] === "\r") end++
      if (text[end] === "\n") end++
      edits.push({ start, end, text: "" })
    }
  } else if (intent.kind === "move") {
    setProp(edits, file, target.obj, "ring", intent.toRing, ["name"])
    if (target.entry.change !== "new") setProp(edits, file, target.obj, "change", intent.direction, ["note", "url", "ring"])
    setProp(edits, file, target.obj, "issue", String(intent.issue), ["since", "change", "note", "url", "ring"], true)
  } else {
    if (intent.url !== undefined) setProp(edits, file, target.obj, "url", intent.url, ["ring", "name"])
    if (intent.note !== undefined) setProp(edits, file, target.obj, "note", intent.note, ["url", "ring", "name"])
    setProp(edits, file, target.obj, "issue", String(intent.issue), ["since", "change", "note", "url", "ring"], true)
  }
  changed[intent.quadrant] = applyEdits(text, edits)
  return changed
}
