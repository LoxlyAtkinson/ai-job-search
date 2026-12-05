import { DEFAULT_LOCATION, fetchHtml, parseSearch, searchUrl, selectJobs } from "../helpers.js"
import { PAGE_DELAY_MS, PortalError, renderSearch, sleep, writeError, type JobResult, type SearchMeta } from "../text.js"

export interface SearchOpts {
  query: string
  location: string
  jobage: number
  page: number
  limit: number
  format: "json" | "table" | "plain"
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const jobs: JobResult[] = []
    let total: number | null = null
    let parsedCount = 0
    for (let page = opts.page; page < opts.page + 2 && jobs.length < opts.limit; page++) {
      if (page > opts.page) await sleep(PAGE_DELAY_MS)
      let html: string
      try {
        html = await fetchHtml(searchUrl(opts.query, opts.location, opts.jobage, page))
      } catch (error) {
        if (page > 1 && error instanceof PortalError && error.code === "NOT_FOUND") break
        throw error
      }
      const parsed = parseSearch(html)
      if (total === null) total = parsed.total
      parsedCount += parsed.jobs.length
      const matched = selectJobs(html, parsed, opts.location, opts.jobage, page)
      if (parsed.jobs.length === 0) break
      const before = jobs.length
      for (const job of matched) {
        if (!jobs.some((existing) => existing.id === job.id)) jobs.push(job)
        if (jobs.length >= opts.limit) break
      }
      if (page > opts.page && jobs.length === before) break
    }
    const trimmed = jobs.slice(0, opts.limit)
    const meta: SearchMeta = {
      count: trimmed.length,
      page: opts.page,
      outcome: trimmed.length ? "ok" : "empty",
      query: opts.query,
      location: opts.location,
      total,
      note: trimmed.length === 0 && parsedCount > 0
        ? `Parsed ${parsedCount} cards; none were in ${opts.location} within ${opts.jobage} days. Careers24's location path still lists nearby provinces.`
        : null,
    }
    process.stdout.write(renderSearch(meta, trimmed, opts.format))
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "SEARCH_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
