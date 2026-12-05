import { DETAIL_URL, htmlFetch, normalizeId, parseJobDetail } from "../helpers.js"
import { PortalError, writeError } from "../text.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const id = normalizeId(opts.id)
  if (!id) {
    writeError(`Could not parse a LinkedIn job id from "${opts.id}"`, "BAD_ID")
    return 1
  }
  try {
    const { status, body } = await htmlFetch(`${DETAIL_URL}/${id}`)
    if (status === 404 || !body) {
      writeError("Job not found", "NOT_FOUND")
      return 1
    }
    const job = parseJobDetail(body, id)
    if (opts.format === "plain") {
      process.stdout.write([
        job.title,
        `${job.company || "—"} · ${job.location || "—"}`,
        job.employmentType ? `Employment: ${job.employmentType}` : "",
        `Status: ${job.isActive ? "ACTIVE" : "CLOSED / EXPIRED"}`,
        "",
        job.description || "(no description)",
        "",
        `URL: ${job.url}`,
      ].filter((line) => line !== "").join("\n") + "\n")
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
