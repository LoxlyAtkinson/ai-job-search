import { describe, expect, test } from "bun:test"
import { parseSearch, selectJobs } from "../src/helpers.ts"

const HTML = `
<div data-at="unified-resultlist" data-atx-component="searchResults" data-atx-onpageview-payload="{&quot;searchResultsTotalJobCount&quot;:1}">
<a href="https://www.pnet.co.za/jobs--Regulatory-Affairs-Scientist-Cape-Town-Example-Lab--4312554-inline.html" data-testid="job-item-title"><div>Regulatory Affairs Scientist</div></a>
<span data-at="job-item-company-name"><div>Example Lab</div></span>
<span data-at="job-item-location"><span>Cape Town</span></span>
<span data-at="job-item-timeago"><time>1 week ago</time></span>
<span data-at="jobcard-content"><span>SAHPRA submissions in a Cape Town laboratory.</span></span>
</div>`

describe("pnet parser", () => {
  test("reads a result card", () => {
    const parsed = parseSearch(HTML)
    expect(parsed.total).toBe(1)
    expect(parsed.jobs[0].id).toBe("4312554")
    expect(parsed.jobs[0].title).toBe("Regulatory Affairs Scientist")
    expect(parsed.jobs[0].company).toBe("Example Lab")
    expect(parsed.jobs[0].location).toBe("Cape Town")
    expect(parsed.jobs[0].snippet).toContain("SAHPRA")
    expect(parsed.jobs[0].url).toContain("4312554-inline.html")
    const kept = selectJobs(HTML, parsed, "Cape Town", 30)
    expect(kept).toHaveLength(1)
  })

  test("a reported total of zero is empty, not a parse failure", () => {
    const html = `<div data-at="unified-resultlist" data-atx-component="searchResults">{&quot;searchResultsTotalJobCount&quot;:0}</div>`
    expect(selectJobs(html, parseSearch(html), "Cape Town", 7)).toEqual([])
  })

  test("a positive total with no cards is a parse failure", () => {
    const html = `<div data-at="unified-resultlist">{&quot;searchResultsTotalJobCount&quot;:4}</div>`
    expect(() => selectJobs(html, parseSearch(html), "Cape Town", 7)).toThrow(/card parser/)
  })
})
