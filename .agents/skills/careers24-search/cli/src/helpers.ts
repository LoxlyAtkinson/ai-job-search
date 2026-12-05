// Careers24 (careers24.com). Public HTML search. robots.txt only disallows
// a list of named crawlers; this CLI's user-agent is not one of them.
// Keyword and place are path segments: /jobs/kw-laboratory/lc-cape-town/

import {
  PortalError,
  blockReason,
  cleanText,
  htmlToPlain,
  inRequestedArea,
  jobPostingJsonLd,
  jsonLdText,
  parseLooseDate,
  proxyUrl,
  snippetOf,
  stripInvisible,
  withinJobAge,
  type JobResult,
} from "./text.js"

export const SITE = "https://www.careers24.com"
export const DEFAULT_LOCATION = "Western Cape"
const UA = "Mozilla/5.0 (compatible; careers24-search-cli/1.0)"

export function slug(value: string): string {
  return value.trim().toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
}

function postedBucket(days: number): number {
  if (days <= 1) return 1
  if (days <= 7) return 7
  if (days <= 14) return 14
  return 30
}

export function searchUrl(query: string, location: string, jobage: number, page: number): string {
  const url = new URL(`${SITE}/jobs/kw-${slug(query)}/lc-${slug(location)}/`)
  url.searchParams.set("sort", "dateposted")
  url.searchParams.set("posted", String(postedBucket(jobage)))
  if (page > 1) url.searchParams.set("page", String(page))
  return url.toString()
}

export async function fetchHtml(url: string): Promise<string> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response: Response
    try {
      const init: RequestInit & { proxy?: string } = {
        headers: {
          "User-Agent": UA,
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en-ZA,en;q=0.9",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(25000),
      }
      const proxy = proxyUrl()
      if (proxy) init.proxy = proxy
      response = await fetch(url, init)
    } catch (error) {
      if (attempt === maxRetries) throw new PortalError(error instanceof Error ? error.message : String(error), "TIMEOUT")
      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    const body = await response.text()
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        throw new PortalError(
          response.status === 429 ? "Careers24 returned 429 after retries" : `Careers24 request failed: ${response.status}`,
          response.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
        )
      }
      await new Promise((resolve) => setTimeout(resolve, delay + Math.floor(Math.random() * 400)))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    const blocked = blockReason(response.status, body)
    if (blocked) throw new PortalError(`Careers24 blocked the request (${blocked}). curl is often challenged here; this CLI uses Bun fetch, which has succeeded.`, "BLOCKED")
    if (response.status === 404) throw new PortalError("Careers24 page was not found", "NOT_FOUND")
    if (!response.ok) throw new PortalError(`Careers24 request failed: ${response.status}`, "HTTP_ERROR")
    return body
  }
  throw new PortalError("Careers24 request failed after retries", "HTTP_ERROR")
}

export interface ParsedSearch {
  jobs: JobResult[]
  total: number | null
}

export function parseSearch(html: string): ParsedSearch {
  const totalRaw = html.match(/id="NumFound"[^>]*value="(\d+)"/)?.[1]
  const total = totalRaw === undefined ? null : Number(totalRaw)
  const jobs: JobResult[] = []
  for (const part of html.split('<div class="job-card"').slice(1)) {
    const id = part.match(/data-id="(\d+)"/)?.[1]
    const href = part.match(/href="(\/jobs\/adverts\/[^"?]+)/)?.[1]
    const title = cleanText(part.match(/<h2>([\s\S]*?)<\/h2>/i)?.[1] || "")
    if (!id || !href || !title) continue
    const items = [...part.matchAll(/<li>([\s\S]*?)<\/li>/gi)].map((item) => cleanText(item[1]))
    const location = items.find((item) => item && !/^job type\b/i.test(item) && !/^posted\b/i.test(item)) || null
    const typeLine = items.find((item) => /^job type\b/i.test(item)) || null
    const posted = items.find((item) => /posted/i.test(item)) || null
    const company = cleanText(part.match(/<img[^>]*alt="([^"]*)"/i)?.[1] || "") || null
    jobs.push(stripInvisible({
      id: id,
      title: title,
      company: company,
      location: location,
      date: parseLooseDate(posted),
      url: `${SITE}${href}`,
      snippet: snippetOf(typeLine),
    }))
  }
  return { jobs, total }
}

export function selectJobs(html: string, parsed: ParsedSearch, location: string, jobage: number, page = 1): JobResult[] {
  if (parsed.jobs.length === 0) {
    const blocked = blockReason(200, html)
    if (blocked) throw new PortalError(`Careers24 blocked the request (${blocked})`, "BLOCKED")
    // A later page keeps NumFound from the search and has no cards once
    // every hit already fitted on the pages before it.
    if (page > 1) return []
    if (parsed.total === 0 || /<h1[^>]*>\s*0\s+/i.test(html)) return []
    if (parsed.total && parsed.total > 0) {
      throw new PortalError(`Careers24 reported ${parsed.total} jobs but the card parser found none`, "PARSE_FAILED")
    }
    throw new PortalError("Careers24 page had no NumFound count and no job cards", "PARSE_FAILED")
  }
  return parsed.jobs.filter((job) => inRequestedArea(location, job.location) && withinJobAge(job.date, jobage))
}

export interface DetailJob extends JobResult {
  description: string | null
  employmentType: string | null
}

export function parseDetail(html: string, fallbackUrl: string): DetailJob {
  const blocked = blockReason(200, html)
  if (blocked) throw new PortalError(`Careers24 detail page is blocked (${blocked})`, "BLOCKED")
  const ld = jobPostingJsonLd(html)
  const heading = html.match(/<h1[^>]*>[\s\S]*?<span>([\s\S]*?)<\/span>/i)
  const title = cleanText(heading?.[1] || "") || jsonLdText(ld?.title) || ""
  const start = html.search(/Vacancy Details/i)
  const end = start >= 0 ? html.indexOf('class="jobblock-alt"', start) : -1
  const description = start >= 0 ? htmlToPlain(html.slice(start, end > start ? end : start + 40000)) : null
  if (!title || !description) throw new PortalError("Careers24 detail page had no vacancy title or body", "PARSE_FAILED")
  const company = jsonLdText(ld?.hiringOrganization)
  const address = (ld?.jobLocation as { address?: { addressLocality?: string; addressRegion?: string } } | undefined)?.address
  const location = [address?.addressLocality, address?.addressRegion].filter(Boolean).join(", ") || null
  const date = typeof ld?.datePosted === "string" ? ld.datePosted.slice(0, 10) : null
  const employmentType = typeof ld?.employmentType === "string" ? ld.employmentType : null
  const id = fallbackUrl.match(/\/jobs\/adverts\/(\d+)/)?.[1] || (typeof ld?.identifier === "object" && ld.identifier && "value" in ld.identifier ? String((ld.identifier as { value?: unknown }).value || "") : "")
  return stripInvisible({
    id: id || fallbackUrl,
    title: title,
    company: company,
    location: location,
    date: date,
    url: fallbackUrl.split("?")[0],
    snippet: snippetOf(description),
    description,
    employmentType,
  })
}

export function normalizeTarget(input: string): string | null {
  const trimmed = input.trim()
  if (/^\d{5,}$/.test(trimmed)) return `${SITE}/jobs/adverts/${trimmed}`
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`)
    if (!/(^|\.)careers24\.com$/i.test(url.hostname)) return null
    if (!/\/jobs\/adverts\/\d+/.test(url.pathname)) return null
    return `${SITE}${url.pathname}`
  } catch {
    return null
  }
}
