// LinkedIn logged-out guest job search.
// Same endpoint JobSpy (MIT, speedyapply/JobSpy) uses:
//   /jobs-guest/jobs/api/seeMoreJobPostings/search
// No login, no cookies, no API key. The user-agent names this CLI.
// Automated access is against LinkedIn's User Agreement; keep volume low.

import {
  PortalError,
  blockReason,
  cleanText,
  proxyUrl,
  stripInvisible,
  visibleHtml,
  withinJobAge,
  type JobResult,
} from "./text.js"

export const SEARCH_URL = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
export const DETAIL_URL = "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting"
export const DEFAULT_LOCATION = "Western Cape, South Africa"
const UA = "Mozilla/5.0 (compatible; linkedin-search-cli/1.0)"

export async function htmlFetch(url: string): Promise<{ status: number; body: string }> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response: Response
    try {
      const init: RequestInit & { proxy?: string } = {
        headers: {
          "User-Agent": UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-ZA,en;q=0.9",
          "X-Requested-With": "XMLHttpRequest",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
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
          response.status === 429 ? "LinkedIn returned 429 after retries" : `LinkedIn request failed: ${response.status}`,
          response.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
        )
      }
      await new Promise((resolve) => setTimeout(resolve, delay + Math.floor(Math.random() * 500)))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (response.status === 404) return { status: 404, body: "" }
    const blocked = blockReason(response.status, body)
    if (blocked) throw new PortalError(`LinkedIn blocked the request (${blocked})`, "BLOCKED")
    if (!response.ok) throw new PortalError(`LinkedIn request failed: ${response.status}`, "HTTP_ERROR")
    if (/authwall|join linkedin|sign in to linkedin/i.test(body.slice(0, 5000)) && !body.includes("urn:li:jobPosting:")) {
      throw new PortalError("LinkedIn returned a login wall instead of job cards", "BLOCKED")
    }
    return { status: response.status, body }
  }
  throw new PortalError("LinkedIn request failed after retries", "HTTP_ERROR")
}

export function parseJobCards(html: string): JobResult[] {
  const results: JobResult[] = []
  const chunks = html.split(/data-entity-urn="urn:li:jobPosting:/).slice(1)
  for (const chunk of chunks) {
    const idMatch = chunk.match(/^(\d+)/)
    if (!idMatch) continue
    const id = idMatch[1]
    const linkMatch = chunk.match(/class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/i)
    const url = linkMatch ? linkMatch[1].split("?")[0] : `https://www.linkedin.com/jobs/view/${id}`
    let title = ""
    const h3 = chunk.match(/class="base-search-card__title"[^>]*>([\s\S]*?)<\/h3>/i)
    if (h3) title = cleanText(h3[1])
    if (!title) {
      const sr = chunk.match(/class="sr-only"[^>]*>([\s\S]*?)<\/span>/i)
      if (sr) title = cleanText(sr[1])
    }
    if (!title) continue
    let company: string | null = null
    const sub = chunk.match(/class="base-search-card__subtitle"[^>]*>([\s\S]*?)<\/h4>/i)
    if (sub) company = cleanText(sub[1]) || null
    const loc = chunk.match(/class="job-search-card__location"[^>]*>([\s\S]*?)<\/span>/i)
    const location = loc ? cleanText(loc[1]) || null : null
    const dt = chunk.match(/datetime="([^"]+)"/i)
    const date = dt ? dt[1].slice(0, 10) : null
    results.push(stripInvisible({
      id: id,
      title: title,
      company: company,
      location: location,
      date: date,
      url: url.startsWith("http") ? url : `https://www.linkedin.com${url}`,
      snippet: null,
    }))
  }
  return results
}

export function classifySearch(html: string, jobage: number): JobResult[] {
  const parsed = parseJobCards(html)
  const jobs = parsed.filter((job) => withinJobAge(job.date, jobage))
  if (jobs.length > 0) return jobs
  if (parsed.length > 0) return []
  const trimmed = html.trim()
  // JobSpy's empty guest body is a doctype plus an empty comment, and nothing else.
  // Any other card-less body is a failure: a short error page must not look like "no jobs".
  if (trimmed === "<!DOCTYPE html>\n\n<!---->" || /^<!DOCTYPE html>\s*<!---->\s*$/i.test(trimmed)) return []
  throw new PortalError(
    "LinkedIn returned a page with no job cards and no empty-results marker. The guest markup may have changed, or the response is a block page the classifier did not recognise.",
    "PARSE_FAILED",
  )
}

export interface JobDetail extends JobResult {
  description: string | null
  seniority: string | null
  employmentType: string | null
  jobFunction: string | null
  industries: string | null
  isActive: boolean
}

export function parseJobDetail(html: string, id: string): JobDetail {
  if (!html.trim()) throw new PortalError("Job not found", "NOT_FOUND")
  if (blockReason(200, html) || /authwall/i.test(html.slice(0, 4000))) {
    throw new PortalError("LinkedIn detail page is a challenge or login wall", "BLOCKED")
  }
  const title = cleanText(html.match(/class="(?:top-card-layout__title|topcard__title)[^"]*"[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1] || "")
  const org = html.match(/class="topcard__org-name-link[^"]*"[^>]*>([\s\S]*?)<\/a>/i)
  const company = org ? cleanText(org[1]) || null : null
  const loc = html.match(/class="topcard__flavor topcard__flavor--bullet"[^>]*>([\s\S]*?)<\/span>/i)
  const location = loc ? cleanText(loc[1]) || null : null
  let description: string | null = null
  const descHtml = extractDiv(html, "show-more-less-html__markup") ?? extractDiv(html, "description__text")
  if (descHtml) {
    const withBreaks = visibleHtml(descHtml).replace(/\s+/g, " ").replace(/<\s*br\s*\/?>/gi, "\n").replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
    description = withBreaks.split("\n").map((line) => cleanText(line)).join("\n").replace(/\n{3,}/g, "\n\n").trim() || null
  }
  if (!title && !description) {
    throw new PortalError("LinkedIn detail page had no title or description", "PARSE_FAILED")
  }
  const criteria: Record<string, string> = {}
  const itemRe = /class="description__job-criteria-subheader"[^>]*>([\s\S]*?)<\/h3>[\s\S]*?class="description__job-criteria-text[^"]*"[^>]*>([\s\S]*?)<\/span>/gi
  let cm: RegExpExecArray | null
  while ((cm = itemRe.exec(html)) !== null) criteria[cleanText(cm[1]).toLowerCase()] = cleanText(cm[2])
  const descStart = html.search(/class="(?:show-more-less-html__markup|description__text)/i)
  const topcard = descStart === -1 ? html : html.slice(0, descStart)
  const isActive = !/closed-job__flavor|no longer accepting applications/i.test(topcard)
  return stripInvisible({
    id: id,
    title: title || "(untitled)",
    company: company,
    location: location,
    date: null,
    url: `https://www.linkedin.com/jobs/view/${id}`,
    snippet: description ? description.slice(0, 280) : null,
    description,
    seniority: criteria["seniority level"] ?? null,
    employmentType: criteria["employment type"] ?? null,
    jobFunction: criteria["job function"] ?? null,
    industries: criteria["industries"] ?? null,
    isActive,
  })
}

function extractDiv(html: string, className: string): string | null {
  const openRe = new RegExp(`<div[^>]*class="[^"]*${className}[^"]*"[^>]*>`, "i")
  const open = openRe.exec(html)
  if (!open) return null
  let i = open.index + open[0].length
  let depth = 1
  while (depth > 0 && i < html.length) {
    const nextOpen = html.indexOf("<div", i)
    const nextClose = html.indexOf("</div>", i)
    if (nextClose === -1) return null
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth++
      i = nextOpen + 4
    } else {
      depth--
      i = nextClose + 6
    }
  }
  return html.slice(open.index + open[0].length, i - 6)
}

export function buildSearchUrl(opts: { query?: string; location: string; jobage: number; page: number }): string {
  const params = new URLSearchParams()
  if (opts.query) params.set("keywords", opts.query)
  params.set("location", opts.location)
  if (opts.jobage > 0) params.set("f_TPR", `r${opts.jobage * 86400}`)
  params.set("start", String((opts.page - 1) * 10))
  return `${SEARCH_URL}?${params.toString()}`
}

const LINKEDIN_HOST = /(^|\.)linkedin\.com$/i

export function normalizeId(input: string): string | null {
  const trimmed = input.trim()
  const urn = trimmed.match(/^urn:li:jobPosting:(\d+)$/)
  if (urn) return urn[1]
  if (/^\d{6,}$/.test(trimmed)) return trimmed
  const hasScheme = /^https?:\/\//i.test(trimmed)
  if (hasScheme || /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    try {
      const parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`)
      if (!LINKEDIN_HOST.test(parsed.hostname)) return null
      const path = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})\/?$/)
      return path ? path[1] : null
    } catch {
      return null
    }
  }
  const slug = trimmed.match(/^[a-z0-9-]*-(\d{6,})$/i)
  return slug ? slug[1] : null
}
