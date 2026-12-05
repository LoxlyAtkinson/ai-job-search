import { describe, expect, test } from "bun:test"
import { runCLI } from "./helpers.ts"

describe("careerjunction cli", () => {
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
})
