import { runSearch } from "./search.js"
import { assertPopulated, writeError, type JobResult } from "../text.js"

export const SELFTEST_QUERY = "medical scientist"
export const SELFTEST_LOCATION = "Western Cape"

/** Known query that returned populated Indeed ZA postings when this portal was added. */
export async function runSelfTest(): Promise<number> {
  const chunks: string[] = []
  const original = process.stdout.write.bind(process.stdout)
  process.stdout.write = ((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk))
    return true
  }) as typeof process.stdout.write
  let code = 1
  try {
    code = await runSearch({
      query: SELFTEST_QUERY,
      location: SELFTEST_LOCATION,
      jobage: 30,
      page: 1,
      limit: 5,
      format: "json",
    })
  } finally {
    process.stdout.write = original
  }
  if (code !== 0) return code
  let parsed: { meta?: { outcome?: string }; results?: JobResult[] }
  try {
    parsed = JSON.parse(chunks.join(""))
  } catch {
    writeError("self-test could not read search JSON", "SELFTEST_FAILED")
    return 1
  }
  if (parsed.meta?.outcome === "empty" || !parsed.results?.length) {
    writeError(
      `self-test query "${SELFTEST_QUERY}" in ${SELFTEST_LOCATION} returned no postings. That is a broken or blocked search, not an empty market: this query had current Indeed ZA results when the portal was registered.`,
      "SELFTEST_EMPTY",
    )
    return 1
  }
  const problem = assertPopulated(parsed.results, ["id", "title", "company", "location", "date", "url", "snippet"])
  if (problem) {
    writeError(problem, "SELFTEST_FIELDS")
    return 1
  }
  process.stdout.write(JSON.stringify({
    ok: true,
    portal: "indeed-za-search",
    query: SELFTEST_QUERY,
    location: SELFTEST_LOCATION,
    count: parsed.results.length,
    sample: parsed.results[0],
  }, null, 2) + "\n")
  return 0
}
