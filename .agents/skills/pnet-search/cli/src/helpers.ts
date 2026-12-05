// PNet (pnet.co.za), part of StepStone. Path search such as
// /jobs/medical-scientist/in-cape-town is public HTML.
// Bun and Node HTTPS clients hang against this host from the network used
// to build the portal; Python's urllib returns the page. The CLI therefore
// fetches with python3, which the framework already requires.
// robots.txt disallows /jobs/*?* except a single ?q= parameter. Recency
// (ag=age_7) and page use a query string. That is called out in SKILL.md
// as personal use.

import { spawn } from "node:child_process"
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

export const SITE = "https://www.pnet.co.za"
export const DEFAULT_LOCATION = "Western Cape"
const UA = "Mozilla/5.0 (compatible; pnet-search-cli/1.0)"

const PY = `
import json, sys, urllib.request, urllib.error
info = json.loads(sys.stdin.buffer.read().decode())
url = info["url"]
headers = info.get("headers") or {}
timeout = int(info.get("timeout") or 35)
proxy = info.get("proxy")
handlers = []
if proxy:
    handlers.append(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
opener = urllib.request.build_opener(*handlers)
request = urllib.request.Request(url, headers=headers, method="GET")
try:
    with opener.open(request, timeout=timeout) as resp:
        body = resp.read(2500000)
        meta = {"status": getattr(resp, "status", 200), "url": resp.geturl()}
except urllib.error.HTTPError as exc:
    body = exc.read(800000)
    meta = {"status": exc.code, "url": exc.geturl() if hasattr(exc, "geturl") else url}
except Exception as exc:
    sys.stderr.write(str(exc))
    sys.exit(2)
sys.stdout.buffer.write((json.dumps(meta) + "\\n").encode())
sys.stdout.buffer.write(body)
`

export function slug(value: string): string {
  return value.trim().toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
}

export function searchUrl(query: string, location: string, jobage: number, page: number): string {
  const url = new URL(`${SITE}/jobs/${slug(query)}/in-${slug(location)}`)
  if (jobage <= 1) url.searchParams.set("ag", "age_1")
  else if (jobage <= 7) url.searchParams.set("ag", "age_7")
  if (page > 1) url.searchParams.set("page", String(page))
  return url.toString()
}

function rewriteFixture(url: string): string {
  const origin = process.env.PORTAL_FIXTURE_ORIGIN
  if (!origin) return url
  const target = new URL(url)
  const local = new URL(origin)
  target.protocol = local.protocol
  target.host = local.host
  return target.toString()
}

export function pythonGet(url: string): Promise<{ status: number; body: string; url: string }> {
  const payload = JSON.stringify({
    url: rewriteFixture(url),
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-ZA,en;q=0.9" },
    timeout: 35,
    proxy: proxyUrl() || "",
  })
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-c", PY], { stdio: ["pipe", "pipe", "pipe"] })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on("data", (chunk) => out.push(chunk))
    child.stderr.on("data", (chunk) => err.push(chunk))
    child.on("error", (error) => reject(new PortalError(error.message, "TRANSPORT")))
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new PortalError(Buffer.concat(err).toString() || `python fetch exited ${code}`, "TRANSPORT"))
        return
      }
      const bytes = Buffer.concat(out)
      const nl = bytes.indexOf(10)
      if (nl < 0) {
        reject(new PortalError("python fetch returned no status line", "TRANSPORT"))
        return
      }
      const meta = JSON.parse(bytes.subarray(0, nl).toString("utf8")) as { status: number; url: string }
      resolve({ status: meta.status, body: bytes.subarray(nl + 1).toString("utf8"), url: meta.url })
    })
    child.stdin.write(payload)
    child.stdin.end()
  })
}

export async function fetchHtml(url: string): Promise<string> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let result: { status: number; body: string }
    try {
      result = await pythonGet(url)
    } catch (error) {
      if (attempt === maxRetries) throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (result.status === 429 || result.status >= 500) {
      if (attempt === maxRetries) {
        throw new PortalError(
          result.status === 429 ? "PNet returned 429 after retries" : `PNet request failed: ${result.status}`,
          result.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
        )
      }
      await new Promise((resolve) => setTimeout(resolve, delay + Math.floor(Math.random() * 400)))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    const blocked = blockReason(result.status, result.body)
    if (blocked) throw new PortalError(`PNet blocked the request (${blocked})`, "BLOCKED")
    if (result.status === 404) throw new PortalError("PNet page was not found", "NOT_FOUND")
    if (result.status >= 400) throw new PortalError(`PNet request failed: ${result.status}`, "HTTP_ERROR")
    return result.body
  }
  throw new PortalError("PNet request failed after retries", "HTTP_ERROR")
}

export interface ParsedSearch {
  jobs: JobResult[]
  total: number | null
  sawResultList: boolean
}

export function parseSearch(html: string): ParsedSearch {
  const totalMatch = html.match(/searchResultsTotalJobCount(?:\\?"|&quot;):(\d+)/)
  const total = totalMatch ? Number(totalMatch[1]) : null
  const sawResultList = html.includes("unified-resultlist") || html.includes("data-atx-component=\"searchResults\"") || html.includes("job-item-title")
  const jobs: JobResult[] = []
  const re = /href="(https:\/\/www\.pnet\.co\.za\/jobs--[^"]+--(\d+)-inline\.html)"/g
  const marks: { index: number; url: string; id: string }[] = []
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) !== null) marks.push({ index: match.index, url: match[1], id: match[2] })
  for (let i = 0; i < marks.length; i++) {
    const chunk = html.slice(marks[i].index, marks[i + 1]?.index ?? marks[i].index + 14000)
    const anchor = chunk.match(/data-testid="job-item-title"[^>]*>([\s\S]*?)<\/a>/i)
    const title = anchor ? cleanText(anchor[1]) : ""
    if (!title) continue
    const company = textAfter(chunk, "job-item-company-name", /data-at="job-item-location"/)
    const location = textAfter(chunk, "job-item-location", /data-at="job-item-middle"|data-at="jobcard-content"|data-at="job-item-timeago"|<time\b/)
    const time = chunk.match(/<time[^>]*>([\s\S]*?)<\/time>/i)
    const date = parseLooseDate(time ? cleanText(time[1]) : null)
    const snippetNode = chunk.match(/data-at="jobcard-content"[^>]*>([\s\S]*?)<\/span>/i)
    jobs.push(stripInvisible({
      id: marks[i].id,
      title: title,
      company: company,
      location: location,
      date: date,
      url: marks[i].url.replace(/&amp;/g, "&"),
      snippet: snippetOf(snippetNode ? cleanText(snippetNode[1]) : null),
    }))
  }
  return { jobs, total, sawResultList }
}

function textAfter(chunk: string, attr: string, until: RegExp): string | null {
  const marker = chunk.indexOf(`data-at="${attr}"`)
  if (marker < 0) return null
  const openEnd = chunk.indexOf(">", marker)
  if (openEnd < 0) return null
  const slice = chunk.slice(openEnd + 1, openEnd + 5000).replace(/<svg[\s\S]*?<\/svg>/gi, "")
  const end = slice.search(until)
  let bounded = end > 0 ? slice.slice(0, end) : slice.slice(0, 600)
  const lastOpen = bounded.lastIndexOf("<")
  const lastClose = bounded.lastIndexOf(">")
  if (lastOpen > lastClose) bounded = bounded.slice(0, lastOpen)
  return cleanText(bounded) || null
}

export function selectJobs(html: string, parsed: ParsedSearch, location: string, jobage: number, page = 1): JobResult[] {
  if (parsed.jobs.length === 0) {
    const blocked = blockReason(200, html)
    if (blocked) throw new PortalError(`PNet blocked the request (${blocked})`, "BLOCKED")
    // A later page keeps the search total and simply has no cards once the
    // hits already fitted on the pages before it.
    if (page > 1) return []
    if (parsed.total === 0) return []
    if (parsed.total && parsed.total > 0) {
      throw new PortalError(`PNet reported ${parsed.total} jobs but the card parser found none`, "PARSE_FAILED")
    }
    if (!parsed.sawResultList) {
      throw new PortalError("PNet response was not a result list and contained no job cards", "PARSE_FAILED")
    }
    throw new PortalError("PNet result list had no job-card anchors. The markup may have changed.", "PARSE_FAILED")
  }
  return parsed.jobs.filter((job) => inRequestedArea(location, job.location) && withinJobAge(job.date, jobage))
}

export interface DetailJob extends JobResult {
  description: string | null
}

export function parseDetail(html: string, id: string, url: string): DetailJob {
  const blocked = blockReason(200, html)
  if (blocked) throw new PortalError(`PNet detail page is blocked (${blocked})`, "BLOCKED")
  const ld = jobPostingJsonLd(html)
  if (!ld) throw new PortalError("PNet detail page had no JobPosting JSON-LD", "PARSE_FAILED")
  const title = jsonLdText(ld.title) || ""
  const company = jsonLdText(ld.hiringOrganization)
  const headerAt = html.indexOf('"listingHeader"')
  const header = headerAt >= 0 ? html.slice(headerAt, headerAt + 1800) : ""
  const listed = header.match(/"location":"([^"]+)"/)?.[1] || null
  const online = header.match(/"onlineDate":"(\d{4}-\d{2}-\d{2})/)?.[1] || null
  const address = (ld.jobLocation as { address?: { addressLocality?: string; addressRegion?: string } } | undefined)?.address
  const fallbackLocation = [address?.addressLocality, address?.addressRegion].filter(Boolean).join(", ") || null
  // JSON-LD jobLocation is often the employer's office, not the vacancy city.
  const location = listed || fallbackLocation
  const description = typeof ld.description === "string" ? htmlToPlain(ld.description) : null
  if (!title || !description) throw new PortalError("PNet detail JSON-LD was missing a title or description", "PARSE_FAILED")
  const date = online || (typeof ld.datePosted === "string" ? ld.datePosted.slice(0, 10) : null)
  return stripInvisible({
    id: id,
    title: cleanText(title),
    company: company,
    location: location,
    date: date,
    url,
    snippet: snippetOf(description),
    description,
  })
}
