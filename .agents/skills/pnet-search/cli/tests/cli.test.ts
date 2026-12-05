import { describe, expect, test } from "bun:test"
import { runCLI } from "./helpers.ts"

describe("pnet cli", () => {
  test("a missing query exits 1 with JSON on stderr", async () => {
    const result = await runCLI(["search"])
    expect(result.exitCode).toBe(1)
    expect(result.stdout).toBe("")
    expect(JSON.parse(result.stderr).code).toBe("BAD_ARG")
  })
  test("an unknown flag is not ignored", async () => {
    const result = await runCLI(["search", "-q", "scientist", "--nope", "1"])
    expect(result.exitCode).toBe(1)
    expect(JSON.parse(result.stderr).code).toBe("UNKNOWN_FLAG")
  })

  test("page 2 is an empty page when every hit already fitted on page 1", async () => {
    const html = `<div data-at="unified-resultlist" data-atx-component="searchResults">{&quot;searchResultsTotalJobCount&quot;:3}</div>`
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch() {
        return new Response(html, { status: 200, headers: { "content-type": "text/html" } })
      },
    })
    try {
      const result = await runCLI(
        ["search", "-q", "laboratory", "-l", "Cape Town", "--page", "2", "--jobage", "30"],
        undefined,
        { PORTAL_FIXTURE_ORIGIN: server.url.origin },
      )
      expect(result.exitCode).toBe(0)
      expect(result.stderr).toBe("")
      const body = JSON.parse(result.stdout)
      expect(body.meta.outcome).toBe("empty")
      expect(body.meta.page).toBe(2)
      expect(body.results).toEqual([])
    } finally {
      server.stop(true)
    }
  })
})
