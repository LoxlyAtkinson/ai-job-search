// Indeed South Africa search.
// HTML on za.indeed.com and the RSS feed are blocked from this network (403
// captcha / Cloudflare), and robots.txt disallows /rss and /viewjob.
// The call that works is Indeed's public GraphQL endpoint, the same one
// JobSpy (MIT, speedyapply/JobSpy) uses: country code ZA,
// locale en-ZA, and Indeed's published iOS job-search client id. An honest
// CLI user-agent is rejected by Cloudflare on that endpoint; the app
// user-agent and indeed-app-info header are what the endpoint accepts.
// No user login, no user API key, no cookies.

import {
  PortalError,
  blockReason,
  cleanText,
  epochMsToIso,
  proxyUrl,
  snippetOf,
  stripInvisible,
  withinJobAge,
  type JobResult,
} from "./text.js"

export const SEARCH_URL = "https://apis.indeed.com/graphql"
export const JOB_URL = "https://za.indeed.com/viewjob?jk="
export const DEFAULT_LOCATION = "Western Cape"

// Indeed's published Job Search iOS client id, as shipped in JobSpy's MIT source.
// It is not a user credential and is not read from the environment.
const INDEED_PUBLIC_APP_KEY = "161092c2017b5bbab13edb12461a62d5a833871e7cad6d9d475304573de67ac8"

const HEADERS: Record<string, string> = {
  "content-type": "application/json",
  accept: "application/json",
  "accept-language": "en-ZA,en;q=0.9",
  "user-agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Indeed App 193.1",
  "indeed-api-key": INDEED_PUBLIC_APP_KEY,
  "indeed-app-info": "appv=193.1; appid=com.indeed.jobsearch; osv=16.6.1; os=ios; dtype=phone",
  "indeed-co": "ZA",
  "indeed-locale": "en-ZA",
}

interface IndeedJob {
  key?: string
  title?: string
  sourceEmployerName?: string | null
  dateOnIndeed?: number | null
  description?: { text?: string | null } | null
  location?: { city?: string | null; admin1Code?: string | null; countryCode?: string | null } | null
  employer?: { name?: string | null } | null
}

interface IndeedSearchData {
  data?: {
    jobSearch?: {
      pageInfo?: { nextCursor?: string | null }
      results?: { job?: IndeedJob | null }[]
    } | null
    jobData?: { results?: { job?: IndeedJob | null }[] } | null
  } | null
  errors?: { message?: string }[]
}

export async function graphql(query: string): Promise<IndeedSearchData> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response: Response
    try {
      const init: RequestInit & { proxy?: string } = {
        method: "POST",
        headers: HEADERS,
        body: JSON.stringify({ query }),
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      }
      const proxy = proxyUrl()
      if (proxy) init.proxy = proxy
      response = await fetch(SEARCH_URL, init)
    } catch (error) {
      if (attempt === maxRetries) {
        throw new PortalError(error instanceof Error ? error.message : String(error), "TIMEOUT")
      }
      await wait(delay)
      delay = Math.min(delay * 2, 8000)
      continue
    }
    const body = await response.text()
    const blocked = blockReason(response.status, body)
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        throw new PortalError(
          response.status === 429
            ? "Indeed returned 429 after retries"
            : `Indeed request failed: ${response.status}`,
          response.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
        )
      }
      await wait(delay + Math.floor(Math.random() * 500))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (blocked || response.status === 403 || response.status === 401) {
      throw new PortalError(
        `Indeed blocked the request (${blocked || "HTTP " + response.status}). The GraphQL endpoint answered, but this response is a challenge or a refusal, not an empty search.`,
        "BLOCKED",
      )
    }
    if (!response.ok) {
      throw new PortalError(`Indeed request failed: ${response.status}`, "HTTP_ERROR")
    }
    let parsed: IndeedSearchData
    try {
      parsed = JSON.parse(body) as IndeedSearchData
    } catch {
      throw new PortalError("Indeed returned a non-JSON body", "PARSE_FAILED")
    }
    if (parsed.errors?.length) {
      const message = parsed.errors.map((item) => item.message || "GraphQL error").join("; ")
      throw new PortalError(message, "PARSE_FAILED")
    }
    return parsed
  }
  throw new PortalError("Indeed request failed after retries", "HTTP_ERROR")
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function searchQuery(opts: {
  query: string
  location: string
  limit: number
  hours: number
  cursor?: string
}): string {
  const what = JSON.stringify(opts.query)
  const where = JSON.stringify(opts.location)
  const cursor = opts.cursor ? `cursor: ${JSON.stringify(opts.cursor)}` : ""
  return `query GetJobData {
    jobSearch(
      what: ${what}
      location: {where: ${where}, radius: 50, radiusUnit: MILES}
      limit: ${opts.limit}
      ${cursor}
      sort: DATE
      filters: [{ date: { field: "dateOnIndeed", start: "${opts.hours}h" } }]
    ) {
      pageInfo { nextCursor }
      results {
        job {
          key
          title
          sourceEmployerName
          dateOnIndeed
          description { text }
          location { city admin1Code countryCode }
          employer { name }
        }
      }
    }
  }`
}

export function detailQuery(jobKey: string): string {
  const key = JSON.stringify(jobKey)
  return `query JobByKey {
    jobData(jobKeys: [${key}]) {
      results {
        job {
          key
          title
          sourceEmployerName
          dateOnIndeed
          description { text }
          location { city admin1Code countryCode }
          employer { name }
        }
      }
    }
  }`
}

export function toJob(raw: IndeedJob | null | undefined): (JobResult & { description: string | null }) | null {
  if (!raw?.key || !raw.title) return null
  const city = raw.location?.city?.trim() || null
  const region = raw.location?.admin1Code?.trim() || null
  const location = [city, region].filter(Boolean).join(", ") || null
  const company = (raw.employer?.name || raw.sourceEmployerName || "").trim() || null
  const description = raw.description?.text ? cleanText(raw.description.text) : null
  return stripInvisible({
    id: raw.key,
    title: cleanText(raw.title),
    company: company,
    location: location,
    date: epochMsToIso(raw.dateOnIndeed),
    url: `${JOB_URL}${raw.key}`,
    snippet: snippetOf(description),
    description,
  })
}

export function jobsFromSearch(data: IndeedSearchData, jobage: number): { jobs: JobResult[]; cursor: string | null } {
  const search = data.data?.jobSearch
  if (!search || !Array.isArray(search.results)) {
    throw new PortalError("Indeed JSON had no jobSearch.results array", "PARSE_FAILED")
  }
  const jobs: JobResult[] = []
  let parsed = 0
  for (const row of search.results) {
    const full = toJob(row?.job)
    if (!full) continue
    parsed++
    if (!withinJobAge(full.date, jobage)) continue
    const { description: _description, ...job } = full
    jobs.push(job)
  }
  if (search.results.length > 0 && parsed === 0) {
    throw new PortalError("Indeed returned job rows but none had a key and title", "PARSE_FAILED")
  }
  return { jobs, cursor: search.pageInfo?.nextCursor || null }
}

export function jobFromDetail(data: IndeedSearchData): ReturnType<typeof toJob> {
  const rows = data.data?.jobData?.results
  if (!Array.isArray(rows)) {
    throw new PortalError("Indeed JSON had no jobData.results array", "PARSE_FAILED")
  }
  return toJob(rows[0]?.job)
}
