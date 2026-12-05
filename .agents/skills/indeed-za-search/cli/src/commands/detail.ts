import { detailQuery, graphql, jobFromDetail } from "../helpers.js"
import { PortalError, writeError } from "../text.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
}

export function normalizeId(input: string): string | null {
  const trimmed = input.trim()
  if (/^[a-f0-9]{8,}$/i.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`)
    if (!/(^|\.)indeed\.com$/i.test(url.hostname)) return null
    return url.searchParams.get("jk")
  } catch {
    return null
  }
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const id = normalizeId(opts.id)
  if (!id) {
    writeError(`Could not parse an Indeed job key from "${opts.id}"`, "BAD_ID")
    return 1
  }
  try {
    const data = await graphql(detailQuery(id))
    const job = jobFromDetail(data)
    if (!job) {
      writeError("Job not found", "NOT_FOUND")
      return 1
    }
    const payload = { ...job, isActive: true }
    if (opts.format === "plain") {
      process.stdout.write(
        [payload.title, `${payload.company || "—"} · ${payload.location || "—"} · ${payload.date || "—"}`, "", payload.description || "(no description)", "", `URL: ${payload.url}`].join("\n") + "\n",
      )
    } else {
      process.stdout.write(JSON.stringify(payload, null, 2) + "\n")
    }
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "DETAIL_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
