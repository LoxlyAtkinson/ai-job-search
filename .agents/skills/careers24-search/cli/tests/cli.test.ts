import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "path"
import { runCLI } from "./helpers.ts"

describe("careers24 cli", () => {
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
    const html = `<h1>3 Laboratory Jobs</h1><input id="NumFound" value="3"><div id="divSearchResults"></div>`
    const dir = mkdtempSync(join(tmpdir(), "careers24-page2-"))
    const preload = join(dir, "fetch.ts")
    writeFileSync(preload, `globalThis.fetch = async (input) => {
      const url = String(input instanceof Request ? input.url : input)
      if (!url.includes("page=2")) throw new Error("expected page 2, got " + url)
      return new Response(${JSON.stringify(html)}, { status: 200, headers: { "content-type": "text/html" } })
    }\n`)
    try {
      const result = await runCLI(
        ["search", "-q", "laboratory", "-l", "Cape Town", "--page", "2", "--jobage", "30"],
        preload,
      )
      expect(result.exitCode).toBe(0)
      expect(result.stderr).toBe("")
      const body = JSON.parse(result.stdout)
      expect(body.meta.outcome).toBe("empty")
      expect(body.meta.page).toBe(2)
      expect(body.results).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
