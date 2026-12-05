import { describe, expect, test } from "bun:test"
import { locationId, parseSearch } from "../src/helpers.ts"

const HTML = `
<h1>Scientist jobs in Western Cape</h1>
<div class="module job-result ">
  <div class="job-result-title"><h2><a jobId="2641717" href="/data-scientist-job-2641717.aspx">Data Scientist</a></h2>
  <h3><a href="/companies/1/top-search">Top Search</a></h3></div>
  <ul>
    <li class="position">Permanent Intermediate position</li>
    <li class="location"><a href="/jobs/stellenbosch">Stellenbosch</a></li>
    <li class="updated-time">Posted 02 Dec 2026</li>
  </ul>
</div>`

describe("careerjunction parser", () => {
  test("reads a result card", () => {
    const jobs = parseSearch(HTML, 60)
    expect(jobs).toHaveLength(1)
    expect(jobs[0].id).toBe("2641717")
    expect(jobs[0].title).toBe("Data Scientist")
    expect(jobs[0].company).toBe("Top Search")
    expect(jobs[0].location).toBe("Stellenbosch")
    expect(jobs[0].date).toBe("2026-12-02")
    expect(jobs[0].url).toBe("https://www.careerjunction.co.za/data-scientist-job-2641717.aspx")
    expect(jobs[0].snippet).toContain("Permanent")
  })

  test("the empty sentence is not a parse failure", () => {
    expect(parseSearch("<html><p>No jobs were found to match your criteria.</p></html>", 7)).toEqual([])
  })

  test("unknown place names fail loudly", () => {
    expect(() => locationId("Atlantis Metro")).toThrow(/Unknown CareerJunction location/)
  })

  test("Western Cape and Cape Town are different areas", () => {
    expect(locationId("Western Cape")).toBe("16149")
    expect(locationId("Cape Town")).toBe("16464")
  })
})
