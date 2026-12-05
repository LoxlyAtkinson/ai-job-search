import { SITE, fetchHtml, parseDetail } from "../helpers.js"
import { PortalError, writeError } from "../text.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
}

export function normalizeId(input: string): { id: string; url: string } | null {
  const trimmed = input.trim()
  if (/^\d{5,}$/.test(trimmed)) return { id: trimmed, url: `${SITE}/jobs--${trimmed}-inline.html` }
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`)
    if (!/(^|\.)pnet\.co\.za$/i.test(url.hostname)) return null
    const id = url.pathname.match(/--(\d+)-inline\.html$/)?.[1]
    if (!id) return null
    return { id, url: url.toString() }
  } catch {
    return null
  }
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const parsed = normalizeId(opts.id)
  if (!parsed) {
    writeError(`Could not parse a PNet job id from "${opts.id}"`, "BAD_ID")
    return 1
  }
  try {
    const html = await fetchHtml(parsed.url)
    const job = parseDetail(html, parsed.id, parsed.url)
    if (opts.format === "plain") {
      process.stdout.write([job.title, `${job.company || "—"} · ${job.location || "—"} · ${job.date || "—"}`, "", job.description || "(no description)", "", `URL: ${job.url}`].join("\n") + "\n")
    } else {
      process.stdout.write(JSON.stringify(job, null, 2) + "\n")
    }
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "DETAIL_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
