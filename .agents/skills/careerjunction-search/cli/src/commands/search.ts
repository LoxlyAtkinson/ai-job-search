import { DEFAULT_LOCATION, fetchHtml, hadCardsOutsideWindow, parseSearch, searchUrl } from "../helpers.js"
import { PortalError, renderSearch, writeError, type SearchMeta } from "../text.js"

export interface SearchOpts {
  query: string
  location: string
  jobage: number
  page: number
  limit: number
  format: "json" | "table" | "plain"
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  if (opts.page > 1) {
    writeError("CareerJunction's public results page has a page size (PerPage, max 50) but no page index. Raise --limit instead of --page.", "UNSUPPORTED")
    return 1
  }
  try {
    const html = await fetchHtml(searchUrl(opts.query, opts.location || DEFAULT_LOCATION, opts.limit))
    const jobs = parseSearch(html, opts.jobage).slice(0, opts.limit)
    const meta: SearchMeta = {
      count: jobs.length,
      page: 1,
      outcome: jobs.length ? "ok" : "empty",
      query: opts.query,
      location: opts.location,
      total: null,
      note: jobs.length === 0 && hadCardsOutsideWindow(html)
        ? `Cards were on the page but none were posted within ${opts.jobage} days.`
        : null,
    }
    process.stdout.write(renderSearch(meta, jobs, opts.format))
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "SEARCH_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
