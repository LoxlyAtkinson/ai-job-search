import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "path"
import { runCLI } from "./helpers.ts"

describe("indeed cli", () => {
  test("a missing query exits 1 with JSON on stderr", async () => {
    const result = await runCLI(["search"])
    expect(result.exitCode).toBe(1)
    expect(result.stdout).toBe("")
    expect(JSON.parse(result.stderr).code).toBe("BAD_ARG")
  })

  test("an unknown flag is not ignored", async () => {
    const result = await runCLI(["search", "-q", "scientist", "--remote", "yes"])
    expect(result.exitCode).toBe(1)
    expect(JSON.parse(result.stderr).code).toBe("UNKNOWN_FLAG")
  })

  test("a fixture search returns the fixture id, title and url", async () => {
    const posted = Date.now() - 2 * 86400000
    const payload = {
      data: {
        jobSearch: {
          pageInfo: {},
          results: [{
            job: {
              key: "abc123def456",
              title: "Medical scientist",
              sourceEmployerName: "Example Lab",
              dateOnIndeed: posted,
              description: { text: "Laboratory microbiology in Cape Town." },
              location: { city: "Cape Town", admin1Code: "WC", countryCode: "ZA" },
            },
          }],
        },
      },
    }
    const dir = mkdtempSync(join(tmpdir(), "indeed-za-"))
    const preload = join(dir, "fetch.ts")
    writeFileSync(preload, `globalThis.fetch = async () => new Response(${JSON.stringify(JSON.stringify(payload))}, { status: 200, headers: { "content-type": "application/json" } })\n`)
    try {
      const result = await runCLI(["search", "-q", "medical scientist", "-l", "Western Cape", "--jobage", "30", "--limit", "5"], preload)
      expect(result.exitCode).toBe(0)
      const body = JSON.parse(result.stdout)
      expect(body.meta.outcome).toBe("ok")
      expect(body.results[0].id).toBe("abc123def456")
      expect(body.results[0].title).toBe("Medical scientist")
      expect(body.results[0].url).toBe("https://za.indeed.com/viewjob?jk=abc123def456")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
