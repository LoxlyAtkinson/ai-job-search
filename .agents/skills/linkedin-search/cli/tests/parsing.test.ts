import { describe, expect, test } from "bun:test"
import { classifySearch, parseJobCards } from "../src/helpers.ts"
import { blockReason } from "../src/text.ts"

const CARD = `
<li><div class="base-search-card" data-entity-urn="urn:li:jobPosting:4494666492">
<a class="base-card__full-link absolute top-0" href="https://www.linkedin.com/jobs/view/medical-scientist-4494666492?trk=x">
<h3 class="base-search-card__title">Medical scientist</h3></a>
<h4 class="base-search-card__subtitle"><a href="https://www.linkedin.com/company/example">Example Lab</a></h4>
<span class="job-search-card__location">Cape Town, Western Cape, South Africa</span>
<time class="job-search-card__listdate" datetime="2026-12-03">3 days ago</time>
</div></li>`

describe("linkedin parser", () => {
  test("reads a guest card", () => {
    const jobs = parseJobCards(CARD)
    expect(jobs).toHaveLength(1)
    expect(jobs[0].id).toBe("4494666492")
    expect(jobs[0].title).toBe("Medical scientist")
    expect(jobs[0].company).toBe("Example Lab")
    expect(jobs[0].location).toContain("Cape Town")
    expect(jobs[0].date).toBe("2026-12-03")
    expect(jobs[0].url).toBe("https://www.linkedin.com/jobs/view/medical-scientist-4494666492")
    expect(jobs[0].snippet).toBeNull()
  })

  test("the guest empty page is an empty result, not a parse failure", () => {
    expect(classifySearch("<!DOCTYPE html>\n\n<!---->", 7)).toEqual([])
  })

  test("unexpected markup is a parse failure", () => {
    expect(() => classifySearch("<html><body>something else entirely that is long enough to not look like the empty guest shell and has no cards in it at all</body></html>", 7)).toThrow(/no job cards/)
  })

  test("a challenge page is not an empty list", () => {
    expect(blockReason(403, "<html>Attention Required")).toBe("HTTP 403")
  })
})
