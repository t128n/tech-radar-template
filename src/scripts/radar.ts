interface EntryPayload {
  id: number
  key: string
  name: string
  quadrant: string
  quadrantId: string
  ring: string
  ringId: string
  url: string | null
  note: string | null
  since: string | null
  change: "up" | "down" | "new" | null
  issue: number | null
  issueUrl: string | null
}

interface Payload {
  edition: string
  entries: EntryPayload[]
}

const text = (value: string | null | undefined) => value ?? ""

export function initRadar(): void {
  const dataElement = document.getElementById("radar-data")
  if (!dataElement?.textContent) return

  let payload: Payload
  try {
    payload = JSON.parse(dataElement.textContent) as Payload
  } catch {
    return
  }

  const root = document.querySelector<HTMLElement>("[data-radar-root]")
  if (!root) return

  const entries = new Map(payload.entries.map((entry) => [entry.key, entry]))
  const marks = [...root.querySelectorAll<SVGElement>("[data-mark-key]")]
  const items = [...root.querySelectorAll<HTMLButtonElement>("[data-entry-key]")]
  const radar = root.querySelector<SVGSVGElement>("svg.radar")

  const detail = document.querySelector<HTMLDialogElement>("#entry-dialog")
  const detailTitle = document.querySelector<HTMLElement>("[data-entry-title]")
  const detailMeta = document.querySelector<HTMLElement>("[data-entry-meta]")
  const detailChange = document.querySelector<HTMLElement>("[data-entry-change]")
  const detailNote = document.querySelector<HTMLElement>("[data-entry-note]")
  const detailLink = document.querySelector<HTMLAnchorElement>("[data-entry-link]")
  const detailLinkRow = document.querySelector<HTMLElement>("[data-entry-link-row]")
  const detailIssue = document.querySelector<HTMLAnchorElement>("[data-entry-issue]")
  const detailIssueRow = document.querySelector<HTMLElement>("[data-entry-issue-row]")
  const detailClose = document.querySelector<HTMLElement>("[data-entry-close]")

  const searchDialog = document.querySelector<HTMLDialogElement>("#search-dialog")
  const searchInput = document.querySelector<HTMLInputElement>("#search-input")
  const searchResults = document.querySelector<HTMLUListElement>("#search-results")
  const searchStatus = document.querySelector<HTMLElement>("[data-search-status]")

  const setHash = (key: string | null): void => {
    const next = key ? `#${key}` : `${location.pathname}${location.search}`
    history.replaceState(null, "", next)
  }

  const setCurrentMark = (key: string | null): void => {
    for (const mark of marks) {
      mark.classList.toggle("is-current", mark.dataset.markKey === key)
    }
    for (const item of items) {
      item.classList.toggle("is-current", item.dataset.entryKey === key)
    }
  }

  const clearHighlight = (): void => {
    radar?.classList.remove("is-highlighting")
    for (const mark of marks) mark.classList.remove("is-highlighted")
    for (const item of items) item.classList.remove("is-active")
  }

  const highlight = (key: string): void => {
    if (!radar) return
    radar.classList.add("is-highlighting")
    for (const mark of marks) {
      mark.classList.toggle("is-highlighted", mark.dataset.markKey === key)
    }
    for (const item of items) {
      item.classList.toggle("is-active", item.dataset.entryKey === key)
    }
  }

  const openDetail = (key: string, options: { hash?: boolean } = {}): void => {
    const entry = entries.get(key)
    if (!entry || !detail) return

    if (detailTitle) detailTitle.textContent = `${entry.id}. ${entry.name}`
    if (detailMeta) detailMeta.textContent = `${entry.ring} · ${entry.quadrant}`
    if (detailChange) {
      detailChange.textContent =
        entry.change === "up"
          ? "Moved in"
          : entry.change === "down"
            ? "Moved out"
            : entry.change === "new"
              ? "New"
              : ""
      detailChange.hidden = !entry.change
    }
    if (detailNote) {
      detailNote.textContent = text(entry.note)
      detailNote.hidden = !entry.note
    }
    if (detailIssue && detailIssueRow) {
      if (entry.issueUrl && entry.issue) {
        detailIssue.href = entry.issueUrl
        detailIssue.textContent = `#${entry.issue} — latest radar change`
        detailIssueRow.hidden = false
      } else {
        detailIssue.removeAttribute("href")
        detailIssueRow.hidden = true
      }
    }
    if (detailLink && detailLinkRow) {
      if (entry.url) {
        detailLink.href = entry.url
        detailLink.textContent = new URL(entry.url).host.replace(/^www\./, "")
        detailLinkRow.hidden = false
      } else {
        detailLink.removeAttribute("href")
        detailLinkRow.hidden = true
      }
    }

    setCurrentMark(key)
    if (!detail.open) detail.showModal()
    detailClose?.focus()

    if (options.hash !== false) setHash(key)
  }

  const closeDetail = (): void => {
    if (detail?.open) detail.close()
  }

  /** Click on an item: go to the issue that put it there; modal only when none recorded. */
  const openEntry = (key: string): void => {
    const entry = entries.get(key)
    if (entry?.issueUrl) window.open(entry.issueUrl, "_blank", "noopener,noreferrer")
    else openDetail(key)
  }

  const results: EntryPayload[] = []
  let activeIndex = -1

  const selectResult = (index: number): void => {
    const options = [...(searchResults?.querySelectorAll<HTMLElement>("[data-result-key]") ?? [])]
    if (!options.length) {
      activeIndex = -1
      searchInput?.removeAttribute("aria-activedescendant")
      return
    }
    activeIndex = Math.max(0, Math.min(index, options.length - 1))
    options.forEach((option, optionIndex) => {
      const active = optionIndex === activeIndex
      option.classList.toggle("is-active", active)
      option.setAttribute("aria-selected", String(active))
    })
    const active = options[activeIndex]
    if (active?.id && searchInput) searchInput.setAttribute("aria-activedescendant", active.id)
    active?.scrollIntoView({ block: "nearest" })
  }

  const openActiveResult = (): void => {
    const entry = results[activeIndex] ?? results[0]
    if (!entry) return
    closeSearch()
    openEntry(entry.key)
  }

  const renderResults = (): void => {
    if (!searchInput || !searchResults) return
    const query = searchInput.value.trim().toLowerCase()
    results.length = 0
    for (const entry of payload.entries) {
      if (!query) {
        results.push(entry)
        continue
      }
      const haystack = `${entry.id} ${entry.name} ${entry.ring} ${entry.quadrant} ${text(entry.note)}`.toLowerCase()
      if (haystack.includes(query)) results.push(entry)
    }

    searchResults.replaceChildren()
    for (const entry of results) {
      const option = document.createElement("li")
      option.className = "search__result"
      option.id = `search-result-${entry.key}`
      option.setAttribute("role", "option")
      option.setAttribute("aria-selected", "false")
      option.dataset.resultKey = entry.key

      const id = document.createElement("span")
      id.className = "search__result-id"
      id.textContent = `${entry.id}.`

      const name = document.createElement("span")
      name.className = "search__result-name"
      name.textContent = entry.name

      const meta = document.createElement("span")
      meta.className = "search__result-meta"
      meta.textContent = `${entry.ring} · ${entry.quadrant}`

      option.append(id, name, meta)
      searchResults.append(option)
    }

    if (!results.length) {
      const empty = document.createElement("li")
      empty.className = "search__empty"
      empty.textContent = "No matches"
      searchResults.append(empty)
    }

    if (searchStatus) {
      searchStatus.textContent = `${results.length} ${results.length === 1 ? "match" : "matches"}`
    }
    selectResult(0)
  }

  const openSearch = (): void => {
    if (!searchDialog || !searchInput) return
    if (detail?.open) closeDetail()
    if (!searchDialog.open) searchDialog.showModal()
    searchInput.value = ""
    searchInput.setAttribute("aria-expanded", "true")
    renderResults()
    searchInput.focus()
  }

  const closeSearch = (): void => {
    if (searchDialog?.open) searchDialog.close()
  }

  for (const mark of marks) {
    const key = mark.dataset.markKey ?? ""
    mark.addEventListener("click", (event) => {
      event.preventDefault()
      openEntry(key)
    })
    mark.addEventListener("mouseenter", () => highlight(key))
    mark.addEventListener("mouseleave", clearHighlight)
    mark.addEventListener("focus", () => highlight(key))
    mark.addEventListener("blur", clearHighlight)
  }

  for (const item of items) {
    const key = item.dataset.entryKey ?? ""
    item.addEventListener("click", () => openEntry(key))
    item.addEventListener("mouseenter", () => highlight(key))
    item.addEventListener("mouseleave", clearHighlight)
    item.addEventListener("focus", () => highlight(key))
    item.addEventListener("blur", clearHighlight)
  }

  detailClose?.addEventListener("click", closeDetail)
  detail?.addEventListener("click", (event) => {
    if (event.target === detail) closeDetail()
  })
  detail?.addEventListener("close", () => {
    setCurrentMark(null)
    if (location.hash) setHash(null)
  })

  searchInput?.addEventListener("input", renderResults)
  searchInput?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      selectResult(activeIndex + 1)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      selectResult(activeIndex - 1)
    } else if (event.key === "Enter") {
      event.preventDefault()
      openActiveResult()
    }
  })

  searchResults?.addEventListener("mousemove", (event) => {
    const option = (event.target as Element | null)?.closest<HTMLElement>("[data-result-key]")
    if (!option) return
    const index = [...searchResults.querySelectorAll<HTMLElement>("[data-result-key]")].indexOf(option)
    if (index !== -1 && index !== activeIndex) selectResult(index)
  })
  searchResults?.addEventListener("click", (event) => {
    const option = (event.target as Element | null)?.closest<HTMLElement>("[data-result-key]")
    const key = option?.dataset.resultKey
    if (!key) return
    closeSearch()
    openEntry(key)
  })
  searchDialog?.addEventListener("click", (event) => {
    if (event.target === searchDialog) closeSearch()
  })
  searchDialog?.addEventListener("close", () => {
    searchInput?.setAttribute("aria-expanded", "false")
  })

  document.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null
    const typing =
      target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault()
      if (searchDialog?.open) {
        searchInput?.focus()
        searchInput?.select()
        return
      }
      openSearch()
      return
    }

    if (event.key === "/" && !typing) {
      event.preventDefault()
      openSearch()
    }
  })

  window.addEventListener("hashchange", () => {
    const key = decodeURIComponent(location.hash.slice(1))
    if (entries.has(key)) openDetail(key, { hash: false })
    else if (detail?.open) closeDetail()
  })

  const initial = decodeURIComponent(location.hash.slice(1))
  if (entries.has(initial)) openDetail(initial, { hash: false })
}
