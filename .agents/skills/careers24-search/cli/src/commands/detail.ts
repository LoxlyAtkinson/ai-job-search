import { fetchHtml, normalizeTarget, parseDetail } from "../helpers.js"
import { PortalError, writeError } from "../text.js"

export interface DetailOpts { id: string; format: "json" | "plain" }

export async function runDetail(opts: DetailOpts): Promise<number> {
  const url = normalizeTarget(opts.id)
  if (!url) { writeError(`Could not parse a Careers24 advert from "${opts.id}"`, "BAD_ID"); return 1 }
  try {
    const html = await fetchHtml(url)
    const job = parseDetail(html, url)
    if (opts.format === "plain") {
      process.stdout.write([job.title, `${job.company || "—"} · ${job.location || "—"} · ${job.date || "—"}`, job.employmentType || "", "", job.description || "(no description)", "", `URL: ${job.url}`].filter((line) => line !== "").join("\n") + "\n")
    } else process.stdout.write(JSON.stringify(job, null, 2) + "\n")
    return 0
  } catch (error) {
    const portal = error instanceof PortalError ? error : new PortalError(error instanceof Error ? error.message : String(error), "DETAIL_FAILED")
    writeError(portal.message, portal.code)
    return 1
  }
}
