---
name: linkedin-search
version: 1.0.0
description: >
  Search LinkedIn's logged-out guest job pages for South Africa, the Western Cape,
  Cape Town, or any other place. Use for vacancies, werk soek, vakatures, hiring,
  medical scientist, laboratory, and microbiology. Trigger phrases: LinkedIn jobs,
  LinkedIn South Africa, Cape Town LinkedIn, Western Cape jobs.
context: fork
allowed-tools: Bash(bun run .agents/skills/linkedin-search/cli/src/cli.ts *)
---

# LinkedIn job search

Logged-out guest search. No login, no cookies, no API key. Default place: **Western Cape, South Africa**.

## Personal use only

Automated access is against LinkedIn's [User Agreement](https://www.linkedin.com/legal/user-agreement). Keep this to a weekly personal search. Do not use it commercially or to pull the board in bulk.

The guest endpoint is the one [JobSpy](https://github.com/speedyapply/JobSpy) (MIT) calls (`/jobs-guest/jobs/api/seeMoreJobPostings/search`). Parsing and the honest user-agent follow the community-portals `linkedin-search` contract. This fork defaults the place to the Western Cape and fails loudly when the page is a login wall, a challenge, or markup with no cards and no empty-page marker.

## Commands

### Search

```bash
bun run .agents/skills/linkedin-search/cli/src/cli.ts search -q "medical scientist" [flags]
```

Query syntax: keywords are sent as LinkedIn's `keywords` parameter. The guest response does not report a total, so phrase quoting was not verified. `OR` is not an operator.

- `--query` / `-q` — required.
- `--location` / `-l` — default `Western Cape, South Africa`. `Cape Town` and `Cape Town, Western Cape, South Africa` also work.
- `--jobage <days>` — `f_TPR`, default 7.
- `--page <n>` — 10 cards per page. Default 1.
- `--limit` / `-n` — default 10. Extra pages wait 2 seconds.
- `--format json|table|plain`.
- `--selftest` or `selftest`.

Exit 0 and `"outcome": "empty"` only when LinkedIn returns its known empty guest page, or every card is outside the date window. A login wall, 403, 429 after retries, or unexpected HTML is exit 1.

### Detail

```bash
bun run .agents/skills/linkedin-search/cli/src/cli.ts detail <id|url>
```

Returns `description` and `isActive`. `isActive: false` means the guest page shows "No longer accepting applications".

### Self-test

`medical scientist` in `Cape Town, Western Cape, South Africa` over 30 days. Exits 1 unless title, company, location, date, and url are populated. Guest cards do not include a description snippet; `snippet` is `null`.

## Examples

```bash
bun run .agents/skills/linkedin-search/cli/src/cli.ts search -q "medical scientist" -l "Cape Town" --jobage 7 --format table
bun run .agents/skills/linkedin-search/cli/src/cli.ts search -q laboratory -l "Western Cape, South Africa" --jobage 14
bun run .agents/skills/linkedin-search/cli/src/cli.ts search -q microbiology -l "Cape Town, Western Cape, South Africa"
bun run .agents/skills/linkedin-search/cli/src/cli.ts selftest
```

## Notes

- Optional proxy: `HTTPS_PROXY` or `PORTAL_PROXY`.
- Attribution: guest URL and card fields from JobSpy `jobspy/linkedin` (MIT). Output hygiene (`visibleHtml`, `stripInvisible`) matches community-portals `linkedin-search`.
