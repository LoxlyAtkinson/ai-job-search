import { describe, expect, test } from "bun:test"
import { jobFromDetail, jobsFromSearch, toJob } from "../src/helpers.ts"
import { blockReason, parseLooseDate } from "../src/text.ts"

const raw = {
  key: "a0c021eb85eb9602",
  title: "Scientist",
  sourceEmployerName: "South African Medical Research Council",
  dateOnIndeed: Date.parse("2026-11-23T00:00:00Z"),
  description: { text: "Supports research in Cape Town.\n\nData analysis." },
  location: { city: "Cape Town", admin1Code: "WC", countryCode: "ZA" },
  employer: { name: "South African Medical Research Council" },
}

describe("indeed parser", () => {
  test("maps a GraphQL job onto the search contract", () => {
    const job = toJob(raw)
    expect(job?.id).toBe("a0c021eb85eb9602")
    expect(job?.title).toBe("Scientist")
    expect(job?.company).toBe("South African Medical Research Council")
    expect(job?.location).toBe("Cape Town, WC")
    expect(job?.date).toBe("2026-11-23")
    expect(job?.url).toBe("https://za.indeed.com/viewjob?jk=a0c021eb85eb9602")
    expect(job?.snippet).toContain("Cape Town")
  })

  test("a valid empty search is not a parse failure", () => {
    const parsed = jobsFromSearch({ data: { jobSearch: { results: [], pageInfo: {} } } }, 7)
    expect(parsed.jobs).toEqual([])
  })

  test("missing jobSearch is a parse failure", () => {
    expect(() => jobsFromSearch({ data: {} }, 7)).toThrow(/jobSearch/)
  })

  test("detail reads jobData", () => {
    const job = jobFromDetail({ data: { jobData: { results: [{ job: raw }] } } })
    expect(job?.title).toBe("Scientist")
    expect(job?.description).toContain("Data analysis")
  })

  test("challenge pages are not empty results", () => {
    expect(blockReason(403, "<html><h1>Additional Verification Required</h1>")).toBe("HTTP 403")
    expect(blockReason(200, "<html><title>Attention Required! | Cloudflare</title><div id='cf-wrapper'>")).toBe("cloudflare")
    expect(blockReason(200, "<html><div class='job'>ok</div>")).toBeNull()
  })

  test("relative dates parse", () => {
    expect(parseLooseDate("1 week ago", new Date("2026-12-05T12:00:00Z"))).toBe("2026-11-28")
  })
})
