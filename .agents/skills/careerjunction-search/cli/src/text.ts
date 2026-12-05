// Shared output hygiene for portal CLIs. Listing text is third-party data.
// visibleHtml and stripInvisible follow community-portals linkedin-search.

export class PortalError extends Error {
  code: string
  constructor(message: string, code: string) {
    super(message)
    this.name = "PortalError"
    this.code = code
  }
}

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export interface JobResult {
  id: string
  title: string
  company: string | null
  location: string | null
  date: string | null
  url: string
  snippet: string | null
}

export interface SearchMeta {
  count: number
  page: number
  outcome: "ok" | "empty"
  query: string | null
  location: string | null
  total: number | null
  note: string | null
}

function numericEntity(cp: number): string {
  return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => numericEntity(parseInt(dec, 10)))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_, hex) => numericEntity(parseInt(hex, 16)))
    .replace(/&nbsp;/g, " ")
}

const INVISIBLE_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F­؜᠎​-‏‪-‮⁠-⁯︀-️﻿\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu

export function stripInvisible<T>(value: T): T {
  if (typeof value === "string") return value.replace(INVISIBLE_CHARS, "") as T
  if (Array.isArray(value)) return value.map(stripInvisible) as T
  if (value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripInvisible(v)])) as T
  }
  return value
}

const ATTRS = String.raw`(?:[^>"']|"[^"]*"|'[^']*')*`
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"])

function isHiddenTag(attrs: string): boolean {
  for (const m of attrs.matchAll(/([^\s"'=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const name = m[1].toLowerCase()
    const value = m[2] ?? m[3] ?? m[4] ?? ""
    if (name === "hidden") return true
    if (name === "style" && /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all)\b/i.test(value)) {
      return true
    }
  }
  return false
}

export function visibleHtml(html: string): string {
  const src = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
  const open = new RegExp(`<([a-zA-Z][a-zA-Z0-9-]*)(\\s${ATTRS})?>`, "g")
  const kept: string[] = []
  let from = 0
  let m: RegExpExecArray | null
  while ((m = open.exec(src)) !== null) {
    if (!m[2] || !isHiddenTag(m[2])) continue
    const tag = m[1].toLowerCase()
    let end = open.lastIndex
    if (!VOID_TAGS.has(tag)) {
      const same = new RegExp(`<(/?)([a-zA-Z][a-zA-Z0-9-]*)${ATTRS}>`, "g")
      same.lastIndex = end
      end = src.length
      let depth = 1
      let s: RegExpExecArray | null
      while ((s = same.exec(src)) !== null) {
        if (s[2].toLowerCase() !== tag) continue
        if (s[1]) depth--
        else depth++
        if (depth === 0) {
          end = same.lastIndex
          break
        }
      }
    }
    kept.push(src.slice(from, m.index))
    from = end
    open.lastIndex = end
  }
  kept.push(src.slice(from))
  return kept.join("")
}

export function cleanText(html: string): string {
  return decodeHtmlEntities(visibleHtml(html).replace(new RegExp(`<${ATTRS}>`, "g"), " ").replace(/\s+/g, " ")).trim()
}

export function htmlToPlain(html: string): string {
  const withBreaks = visibleHtml(html)
    .replace(/\s+/g, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|ul|ol|div|h\d|tr)>/gi, "\n")
  return withBreaks
    .split("\n")
    .map((line) => cleanText(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export function snippetOf(text: string | null, max = 280): string | null {
  if (!text) return null
  const flat = text.replace(/\s+/g, " ").trim()
  if (!flat) return null
  return flat.length <= max ? flat : flat.slice(0, max - 1).trimEnd() + "…"
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function parseLooseDate(text: string | null, now = new Date()): string | null {
  if (!text) return null
  const t = text.replace(/\s+/g, " ").trim()
  const abs = t.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/)
  if (abs) {
    const month = MONTHS[abs[2].slice(0, 3).toLowerCase()]
    if (month === undefined) return null
    const day = Number(abs[1])
    const year = Number(abs[3])
    const utc = new Date(Date.UTC(year, month, day))
    if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month || utc.getUTCDate() !== day) return null
    return isoDay(utc)
  }
  const rel = t.toLowerCase()
  const shift = (days: number) => isoDay(new Date(now.getTime() - days * 86400000))
  if (/\b(today|just now|moments? ago|\d+\s+hours?\s+ago|\d+\s+minutes?\s+ago)\b/.test(rel)) return shift(0)
  if (/\byesterday\b/.test(rel)) return shift(1)
  const n = rel.match(/\b(\d+)\s+(day|week|month)s?\s+ago\b/)
  if (n) {
    const k = Number(n[1])
    const days = n[2] === "month" ? k * 30 : n[2] === "week" ? k * 7 : k
    return shift(days)
  }
  return null
}

export function epochMsToIso(ms: number | null | undefined): string | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return null
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return isoDay(date)
}

/** True when a dated posting is inside the window. A null date is kept (unknown, not old). */
export function withinJobAge(iso: string | null, days: number, now = new Date()): boolean {
  if (!iso) return true
  const posted = Date.parse(`${iso}T00:00:00Z`)
  if (Number.isNaN(posted)) return true
  const cutoff = Date.parse(`${isoDay(new Date(now.getTime() - days * 86400000))}T00:00:00Z`)
  return posted >= cutoff
}

const WESTERN_CAPE_PLACES = [
  "western cape", "cape town", "stellenbosch", "bellville", "paarl", "george", "worcester",
  "somerset", "durbanville", "milnerton", "goodwood", "brackenfell", "kuils", "strand",
  "muizenberg", "claremont", "observatory", "woodstock", "century city", "tyger",
  "southern suburbs", "northern suburbs", "winelands", "west coast", "garden route",
  "overberg", "knysna", "mossel", "oudtshoorn", "hermanus", "wellington", "franschhoek",
  "constantia", "rondebosch", "pinelands", "parow", "table view", "blouberg", "fish hoek",
  "hout bay", "sea point", "gardens", "cbd", "kraaifontein", "mitchells plain", "khayelitsha",
  "atlantis", "malmesbury", "vredenburg", "swellendam", "caledon", "grabouw", "stellenberg",
]

/**
 * Whether a card's location is the place the user asked for.
 * "Western Cape" also matches towns in that province. "Cape Town" does not match
 * "Northern Cape" or another province named only as a province.
 */
export function inRequestedArea(requested: string, card: string | null): boolean {
  if (!card || !card.trim()) return false
  const req = requested.toLowerCase().trim()
  const loc = card.toLowerCase()
  if (loc.includes(req)) return true
  if (req.includes("western cape")) return WESTERN_CAPE_PLACES.some((place) => loc.includes(place))
  const words = req.split(/[^a-z]+/).filter((word) => word.length > 3 && !["south", "africa", "region"].includes(word))
  if (words.length === 0) return false
  return words.every((word) => loc.includes(word))
}

export function blockReason(status: number, body: string): string | null {
  if (status === 401 || status === 403) return `HTTP ${status}`
  const head = body.slice(0, 6000).toLowerCase()
  if (head.includes("additional verification required")) return "captcha"
  if (head.includes("attention required") && (head.includes("cloudflare") || head.includes("cf-wrapper"))) return "cloudflare"
  if (head.includes("just a moment") && head.includes("cloudflare")) return "cloudflare-challenge"
  if (head.includes("cf-browser-verification") || head.includes("challenge-platform")) return "challenge"
  if (/\/cdn-cgi\/challenge/.test(head) || head.includes("hcaptcha") || head.includes("g-recaptcha")) return "captcha"
  return null
}

export function jobPostingJsonLd(html: string): Record<string, unknown> | null {
  const re = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]) as unknown
      const nodes = Array.isArray(data) ? data : [data]
      for (const node of nodes) {
        if (!node || typeof node !== "object") continue
        const typed = node as Record<string, unknown>
        const kind = typed["@type"]
        if (kind === "JobPosting" || (Array.isArray(kind) && kind.includes("JobPosting"))) return typed
      }
    } catch {
      // The next block may still be valid JSON-LD.
    }
  }
  return null
}

export function jsonLdText(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (value && typeof value === "object" && "name" in value) {
    const name = (value as { name?: unknown }).name
    if (typeof name === "string" && name.trim()) return name.trim()
  }
  return null
}

export function renderSearch(meta: SearchMeta, results: JobResult[], format: string): string {
  if (format === "table") {
    if (results.length === 0) return meta.outcome === "empty" ? "No results.\n" : "No results.\n"
    const rows = results.map((job) => {
      const title = job.title.slice(0, 42).padEnd(42)
      const company = (job.company || "—").slice(0, 26).padEnd(26)
      const loc = (job.location || "—").slice(0, 24).padEnd(24)
      return `${job.id.slice(0, 12).padEnd(12)} ${title} ${company} ${loc} ${job.date || "—"}`
    })
    const header = `${"ID".padEnd(12)} ${"TITLE".padEnd(42)} ${"COMPANY".padEnd(26)} ${"LOCATION".padEnd(24)} DATE`
    return [header, "-".repeat(header.length), ...rows].join("\n") + "\n"
  }
  if (format === "plain") {
    if (results.length === 0) return "No results.\n"
    return results.map((job) =>
      `${job.title}\n  ${job.company || "—"} · ${job.location || "—"} · ${job.date || "—"}\n  id: ${job.id}\n  ${job.url}${job.snippet ? `\n  ${job.snippet}` : ""}`,
    ).join("\n\n") + "\n"
  }
  return JSON.stringify({ meta, results }, null, 2) + "\n"
}

export function assertPopulated(jobs: JobResult[], required: (keyof JobResult)[]): string | null {
  if (jobs.length === 0) return "self-test query returned no postings"
  const sample = jobs.slice(0, 3)
  const problems: string[] = []
  sample.forEach((job, index) => {
    for (const key of required) {
      const value = job[key]
      if (typeof value !== "string" || !value.trim()) problems.push(`result ${index} ${key} is empty`)
    }
    if (job.title && /<[a-z!/]/i.test(job.title)) problems.push(`result ${index} title still contains HTML`)
    if (job.snippet && /<[a-z!/]/i.test(job.snippet)) problems.push(`result ${index} snippet still contains HTML`)
    if (job.url && !/^https:\/\//.test(job.url)) problems.push(`result ${index} url is not https`)
  })
  return problems.length ? problems.join("; ") : null
}

export const PAGE_DELAY_MS = 2000

export function proxyUrl(): string | undefined {
  const value = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.PORTAL_PROXY
  return value && value.trim() ? value.trim() : undefined
}
