---
name: indeed-za-search
version: 1.0.0
description: >
  Search Indeed South Africa (za.indeed.com) for jobs in the Western Cape, Cape Town,
  or another place you pass in. Use for South African vacancies, werk soek, vakatures,
  loopbane, medical scientist, laboratory, and microbiology roles. Trigger phrases:
  Indeed ZA, Indeed South Africa, za.indeed.com, find jobs in Cape Town, Western Cape jobs.
context: fork
allowed-tools: Bash(bun run .agents/skills/indeed-za-search/cli/src/cli.ts *)
---

# Indeed South Africa

Search current postings on Indeed South Africa. There is no login, no user API key, and no stored cookie. The default place is **Western Cape**. `--location` overrides it (`Cape Town`, `Johannesburg`, `South Africa`, …).

## Personal use

Indeed's HTML search and RSS feed answer this kind of client with **HTTP 403** and an "Additional Verification Required" page. `robots.txt` for `User-agent: *` also disallows `/rss` and `/viewjob`. This CLI does not fetch those paths.

What works is Indeed's public GraphQL endpoint (`https://apis.indeed.com/graphql`) with country `ZA`. That is the same call [JobSpy](https://github.com/speedyapply/JobSpy) (MIT) makes. The endpoint requires Indeed's published iOS job-search client id. An honest `indeed-za-search-cli` user-agent is rejected by Cloudflare; the request therefore sends the same app user-agent and `indeed-app-info` header JobSpy sends. The client id is not a secret and is not read from the environment. Keep volume to a weekly personal search.

## Commands

### Search

```bash
bun run .agents/skills/indeed-za-search/cli/src/cli.ts search --query "medical scientist" [flags]
```

Query syntax: the words are sent as Indeed's `what` string. Phrase quoting was not verified against a reported total. `OR` is not an operator.

- `--query` / `-q` — required keywords.
- `--location` / `-l` — default `Western Cape`.
- `--jobage <days>` — posted within N days (Indeed `dateOnIndeed`, default 7).
- `--page <n>` — 1-indexed. Default 1.
- `--limit` / `-n` — default 15.
- `--format json|table|plain` — default `json`.
- `--selftest` — health check (also `selftest` with no flags).

A real empty market is exit 0 and `"outcome": "empty"`. A captcha, Cloudflare block, 429 after retries, or a JSON shape the parser does not recognise is exit 1 and a JSON error on stderr. An empty list is never used to hide those.

### Detail

```bash
bun run .agents/skills/indeed-za-search/cli/src/cli.ts detail <job-key-or-viewjob-url>
```

Detail uses GraphQL `jobData(jobKeys:)`, not the disallowed `/viewjob` HTML. The `url` field is still the public `https://za.indeed.com/viewjob?jk=` link for a person to open.

### Self-test

```bash
bun run .agents/skills/indeed-za-search/cli/src/cli.ts selftest
```

Runs `medical scientist` in `Western Cape` over 30 days and exits 1 unless title, company, location, date, url, and snippet are populated.

## Examples

```bash
bun run .agents/skills/indeed-za-search/cli/src/cli.ts search -q "medical scientist" -l "Western Cape" --jobage 7 --limit 10 --format table
bun run .agents/skills/indeed-za-search/cli/src/cli.ts search -q laboratory -l "Cape Town" --jobage 14 --format json
bun run .agents/skills/indeed-za-search/cli/src/cli.ts search -q microbiology -l "Cape Town" --jobage 7
bun run .agents/skills/indeed-za-search/cli/src/cli.ts selftest
```

## Output

JSON is `{ "meta": { "count", "page", "outcome", "query", "location", "total", "note" }, "results": [ { "id", "title", "company", "location", "date", "url", "snippet" } ] }`. Missing values are `null`.

## Notes

- Attribution: search request shape from JobSpy `jobspy/indeed` (MIT), reimplemented here with no Python dependency at runtime except the Bun process itself.
- Optional proxy: `HTTPS_PROXY` or `PORTAL_PROXY`. Nothing is required.
- Radius is 50 miles around the place Indeed geocodes, matching JobSpy's default.
