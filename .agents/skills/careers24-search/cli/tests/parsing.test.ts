import { describe, expect, test } from "bun:test"
import { parseSearch, selectJobs } from "../src/helpers.ts"

const HTML = `
<h1>2 Laboratory Jobs</h1>
<input id="NumFound" name="NumFound" value="2">
<div class="job-card" data-control="job-card" data-id="2402890">
<a href="/jobs/adverts/2402890-laboratory-assistant-cape-town/?jobindex=1"><h2>Laboratory Assistant</h2></a>
<ul>
<li>Cape Town</li>
<li>Job Type: Permanent</li>
<li>Posted: 04 Dec 2026 <br /><span>27 Days left</span></li>
</ul>
<img alt="Example Lab" src="/logo.png">
</div>
<div class="job-card" data-id="2402006">
<a href="/jobs/adverts/2402006-nurse-gauteng/"><h2>Nurse</h2></a>
<ul><li>Gauteng</li><li>Job Type: Contract</li><li>Posted: 01 Dec 2026</li></ul>
<img alt="Other Co" src="/x.png">
</div>`

describe("careers24 parser", () => {
  test("keeps the Cape Town card and drops another province", () => {
    const parsed = parseSearch(HTML)
    expect(parsed.total).toBe(2)
    const kept = selectJobs(HTML, parsed, "Cape Town", 60)
    expect(kept.map((job) => job.id)).toEqual(["2402890"])
    expect(kept[0].title).toBe("Laboratory Assistant")
    expect(kept[0].company).toBe("Example Lab")
    expect(kept[0].date).toBe("2026-12-04")
    expect(kept[0].url).toBe("https://www.careers24.com/jobs/adverts/2402890-laboratory-assistant-cape-town/")
    expect(kept[0].snippet).toContain("Permanent")
  })

  test("NumFound 0 is an empty search", () => {
    const html = `<h1>0 Medical Scientist Jobs</h1><input id="NumFound" value="0"><div id="divSearchResults"></div>`
    expect(selectJobs(html, parseSearch(html), "Cape Town", 14)).toEqual([])
  })
})
