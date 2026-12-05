// CareerJunction (careerjunction.co.za). Public HTML results at
// /jobs/results?keywords=&location=<id>. robots.txt allows /.
// Location is a numeric area id. Names below come from the public search form.

import {
  PortalError,
  blockReason,
  cleanText,
  htmlToPlain,
  parseLooseDate,
  proxyUrl,
  snippetOf,
  stripInvisible,
  withinJobAge,
  type JobResult,
} from "./text.js"

export const SITE = "https://www.careerjunction.co.za"
export const DEFAULT_LOCATION = "Western Cape"
const UA = "Mozilla/5.0 (compatible; careerjunction-search-cli/1.0)"

export const LOCATIONS: Record<string, string> = {
  "work from home": "100000",
  "gauteng": "2747",
  "johannesburg south": "28880",
  "johannesburg": "5108",
  "johannesburg region": "5108",
  "pretoria": "10860",
  "pretoria region": "10860",
  "east rand": "27990",
  "west rand": "28022",
  "vaal": "28019",
  "western cape": "16149",
  "cape town": "16464",
  "cape town region": "16464",
  "winelands": "17903",
  "west coast": "17904",
  "garden route": "17912",
  "overberg": "17902",
  "karoo": "17906",
  "kwazulu-natal": "13131",
  "kwazulu natal": "13131",
  "durban": "13431",
  "durban region": "13431",
  "north coast": "17899",
  "midlands": "17910",
  "midlands & interior": "17910",
  "south coast": "28020",
  "eastern cape": "2",
  "free state": "1782",
  "mpumalanga": "14867",
  "limpopo": "14594",
  "north west": "15372",
  "northern cape": "15837",
  "international": "1000001",
}

export function locationId(input: string): string {
  const trimmed = input.trim()
  if (/^\d+$/.test(trimmed)) return trimmed
  const key = trimmed.toLowerCase().replace(/\s+/g, " ")
  const id = LOCATIONS[key]
  if (!id) {
    throw new PortalError(
      `Unknown CareerJunction location "${input}". Use a name such as "Western Cape" or "Cape Town", or a numeric area id. Known names: ${Object.keys(LOCATIONS).join(", ")}`,
      "BAD_LOCATION",
    )
  }
  return id
}

export function searchUrl(query: string, location: string, perPage: number): string {
  const url = new URL(`${SITE}/jobs/results`)
  url.searchParams.set("keywords", query)
  url.searchParams.set("location", locationId(location))
  url.searchParams.set("PerPage", String(Math.min(Math.max(perPage, 1), 50)))
  return url.toString()
}

export async function fetchHtml(url: string): Promise<string> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response: Response
    try {
      const init: RequestInit & { proxy?: string } = {
        headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "en-ZA,en;q=0.9" },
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
          response.status === 429 ? "CareerJunction returned 429 after retries" : `CareerJunction request failed: ${response.status}`,
          response.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
        )
      }
      await new Promise((resolve) => setTimeout(resolve, delay + Math.floor(Math.random() * 400)))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    const blocked = blockReason(response.status, body)
    if (blocked) throw new PortalError(`CareerJunction blocked the request (${blocked})`, "BLOCKED")
    if (!response.ok) throw new PortalError(`CareerJunction request failed: ${response.status}`, "HTTP_ERROR")
    return body
  }
  throw new PortalError("CareerJunction request failed after retries", "HTTP_ERROR")
}

const EMPTY = /No jobs were found to match your criteria/i

export function parseSearch(html: string, jobage: number): JobResult[] {
  const blocked = blockReason(200, html)
  if (blocked) throw new PortalError(`CareerJunction blocked the request (${blocked})`, "BLOCKED")
  const parts = html.split('class="module job-result').slice(1)
  if (parts.length === 0) {
    if (EMPTY.test(html)) return []
    throw new PortalError(
      "CareerJunction page had no job-result cards and no empty-results sentence. The markup may have changed.",
      "PARSE_FAILED",
    )
  }
  const jobs: JobResult[] = []
  let parsed = 0
  for (const part of parts) {
    const link = part.match(/<h2>\s*<a[^>]*jobId="(\d+)"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
      || part.match(/<h2>\s*<a[^>]*href="([^"]+)"[^>]*jobId="(\d+)"[^>]*>([\s\S]*?)<\/a>/i)
    if (!link) continue
    const id = link[1].match(/^\d+$/) ? link[1] : link[2]
    const href = link[1].match(/^\d+$/) ? link[2] : link[1]
    const title = cleanText(link[3] || link[1])
    if (!/^\d+$/.test(id) || !title) continue
    parsed++
    const company = cleanText(part.match(/<h3>\s*<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || "") || null
    const location = cleanText(part.match(/<li class="location">([\s\S]*?)<\/li>/i)?.[1] || "") || null
    const posted = cleanText(part.match(/<li class="updated-time">([\s\S]*?)<\/li>/i)?.[1] || "")
    const position = cleanText(part.match(/<li class="position">([\s\S]*?)<\/li>/i)?.[1] || "") || null
    const job: JobResult = stripInvisible({
      id: id,
      title: title,
      company: company,
      location: location,
      date: parseLooseDate(posted),
      url: href.startsWith("http") ? href : `${SITE}${href}`,
      snippet: snippetOf(position),
    })
    if (withinJobAge(job.date, jobage)) jobs.push(job)
  }
  if (parsed === 0) {
    throw new PortalError("CareerJunction job cards were present but none had a title and job id", "PARSE_FAILED")
  }
  return jobs
}

export function hadCardsOutsideWindow(html: string): boolean {
  return html.includes('class="module job-result') && !EMPTY.test(html)
}

export interface DetailJob extends JobResult {
  description: string | null
}

export function parseDetail(html: string, url: string): DetailJob {
  const blocked = blockReason(200, html)
  if (blocked) throw new PortalError(`CareerJunction detail page is blocked (${blocked})`, "BLOCKED")
  const title = cleanText(html.match(/<h1>([\s\S]*?)<\/h1>/i)?.[1] || "")
  const company = cleanText(html.match(/<div class="name-wrapper">[\s\S]*?<h2>([\s\S]*?)<\/h2>/i)?.[1] || "") || null
  const location = cleanText(html.match(/<li class="location">([\s\S]*?)<\/li>/i)?.[1] || "") || null
  const posted = cleanText(html.match(/<li class="updated-time">([\s\S]*?)<\/li>/i)?.[1] || "")
  const start = html.indexOf('class="job-details-description"')
  if (start < 0 || !title) throw new PortalError("CareerJunction detail page had no description block", "PARSE_FAILED")
  const description = htmlToPlain(html.slice(start, start + 50000))
  if (!description) throw new PortalError("CareerJunction description block was empty", "PARSE_FAILED")
  const id = url.match(/(\d+)\.aspx/)?.[1] || html.match(/jobId="(\d+)"/)?.[1] || url
  return stripInvisible({
    id: id,
    title: title,
    company: company,
    location: location,
    date: parseLooseDate(posted),
    url: url.startsWith("http") ? url : `${SITE}${url}`,
    snippet: snippetOf(description),
    description,
  })
}

export function normalizeTarget(input: string): string | null {
  const trimmed = input.trim()
  if (/^\d{5,}$/.test(trimmed)) return `${SITE}/job-${trimmed}.aspx`
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`)
    if (!/(^|\.)careerjunction\.co\.za$/i.test(url.hostname)) return null
    if (!/\d+\.aspx$/i.test(url.pathname) && !/\/job-\d+/.test(url.pathname)) return null
    return `${SITE}${url.pathname}`
  } catch {
    return null
  }
}
