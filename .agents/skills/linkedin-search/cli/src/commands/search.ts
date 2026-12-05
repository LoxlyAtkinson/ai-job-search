import { buildSearchUrl, classifySearch, htmlFetch } from "../helpers.js"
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
    let page = opts.page
    const lastPage = opts.page + 2
    while (jobs.length < opts.limit && page <= lastPage) {
      if (page > opts.page) await sleep(PAGE_DELAY_MS)
      const { body } = await htmlFetch(buildSearchUrl({ query: opts.query, location: opts.location, jobage: opts.jobage, page }))
      const found = classifySearch(body, opts.jobage)
      if (found.length === 0) break
      for (const job of found) {
        if (!jobs.some((existing) => existing.id === job.id)) jobs.push(job)
        if (jobs.length >= opts.limit) break
      }
      page++
    }
    const trimmed = jobs.slice(0, opts.limit)
    const meta: SearchMeta = {
      count: trimmed.length,
      page: opts.page,
      outcome: trimmed.length ? "ok" : "empty",
      query: opts.query,
      location: opts.location,
      total: null,
      note: trimmed.length ? null : "LinkedIn returned an empty guest page or nothing inside the date window",
    }
    process.stdout.write(renderSearch(meta, trimmed, opts.format))
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "SEARCH_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
