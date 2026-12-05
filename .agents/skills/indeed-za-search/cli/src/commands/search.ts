import { DEFAULT_LOCATION, graphql, jobsFromSearch, searchQuery } from "../helpers.js"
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
    const pageSize = Math.min(opts.limit, 15)
    const hours = opts.jobage * 24
    let cursor: string | undefined
    // Indeed's cursor is opaque. --page walks forward from the first page.
    for (let page = 1; page < opts.page; page++) {
      if (page > 1) await sleep(PAGE_DELAY_MS)
      const skipped = await graphql(searchQuery({ query: opts.query, location: opts.location, limit: pageSize, hours, cursor }))
      const step = jobsFromSearch(skipped, opts.jobage)
      if (!step.cursor) {
        return writeEmpty(opts, "Indeed had no further page")
      }
      cursor = step.cursor
    }
    const jobs: JobResult[] = []
    let pagesFetched = 0
    while (jobs.length < opts.limit && pagesFetched < 3) {
      if (pagesFetched > 0) await sleep(PAGE_DELAY_MS)
      const data = await graphql(searchQuery({
        query: opts.query,
        location: opts.location || DEFAULT_LOCATION,
        limit: pageSize,
        hours,
        cursor,
      }))
      const step = jobsFromSearch(data, opts.jobage)
      pagesFetched++
      for (const job of step.jobs) {
        if (!jobs.some((existing) => existing.id === job.id)) jobs.push(job)
        if (jobs.length >= opts.limit) break
      }
      if (!step.cursor || step.jobs.length === 0) break
      cursor = step.cursor
    }
    const trimmed = jobs.slice(0, opts.limit)
    if (trimmed.length === 0) return writeEmpty(opts, null)
    const meta: SearchMeta = {
      count: trimmed.length,
      page: opts.page,
      outcome: "ok",
      query: opts.query,
      location: opts.location,
      total: null,
      note: null,
    }
    process.stdout.write(renderSearch(meta, trimmed, opts.format))
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "SEARCH_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}

function writeEmpty(opts: SearchOpts, note: string | null): number {
  const meta: SearchMeta = {
    count: 0,
    page: opts.page,
    outcome: "empty",
    query: opts.query,
    location: opts.location,
    total: 0,
    note,
  }
  process.stdout.write(renderSearch(meta, [], opts.format))
  return 0
}
