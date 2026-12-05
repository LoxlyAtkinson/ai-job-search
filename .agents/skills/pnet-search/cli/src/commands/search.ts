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
    let parsedCount = 0
    let total: number | null = null
    const last = opts.page + 1
    for (let page = opts.page; page <= last && jobs.length < opts.limit; page++) {
      if (page > opts.page) await sleep(PAGE_DELAY_MS)
      let html: string
      try {
        html = await fetchHtml(searchUrl(opts.query, opts.location || DEFAULT_LOCATION, opts.jobage, page))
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
      if (jobs.length === before && page > opts.page) break
    }
    const trimmed = jobs.slice(0, opts.limit)
    const note = trimmed.length === 0 && parsedCount > 0
      ? `Parsed ${parsedCount} cards; none were in ${opts.location} within ${opts.jobage} days. PNet mixes in semantic matches from other provinces.`
      : opts.jobage <= 7
        ? "Recency uses PNet's ag=age_1 or ag=age_7 query. robots.txt disallows /jobs/*?* ; this is personal use."
        : "PNet only offers 1-day and 7-day facets. Wider windows are filtered from the relevance page."
    const meta: SearchMeta = {
      count: trimmed.length,
      page: opts.page,
      outcome: trimmed.length ? "ok" : "empty",
      query: opts.query,
      location: opts.location,
      total,
      note,
    }
    process.stdout.write(renderSearch(meta, trimmed, opts.format))
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "SEARCH_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
