---
name: careers24-search
version: 1.0.0
description: >
  Search Careers24 (careers24.com) for South African jobs in the Western Cape,
  Cape Town, and other provinces. Use for vakatures, werk soek, loopbane,
  laboratory, medical scientist, and microbiology. Trigger phrases: Careers24 jobs,
  careers24.com, Careers24 Cape Town.
context: fork
allowed-tools: Bash(bun run .agents/skills/careers24-search/cli/src/cli.ts *)
---

# Careers24 search

Public HTML search. No login and no cookies. Default place: **Western Cape**.

`robots.txt` disallows a named list of crawlers (`Scrapy`, `SemrushBot`, and others) and has no `User-agent: *` block, so this CLI's own user-agent is allowed. curl from this network sometimes receives a Cloudflare "Sorry, you have been blocked" page; Bun fetch received HTTP 200.

The location path is not strict: a Cape Town search also lists other provinces. Those cards are dropped. Exit 0 with `outcome: empty` when the page says `NumFound` 0 (the `medical scientist` Cape Town search did) or when every remaining card is outside the place or the date window. Exit 1 when `NumFound` is positive but no card parses, or when the response is a block page.

## Commands

```bash
bun run .agents/skills/careers24-search/cli/src/cli.ts search -q laboratory [flags]
```

Query syntax: keywords and the place are slugified into `/jobs/kw-<keywords>/lc-<place>/`. Quotes and `OR` are not operators.

- `--location` / `-l` — default `Western Cape`.
- `--jobage` — mapped to Careers24's 1 / 7 / 14 / 30 day `posted` values, then checked against the "Posted:" date. Default 7.
- `--page`, `--limit` (default 15), `--format`, `--selftest`.

### Detail

```bash
bun run .agents/skills/careers24-search/cli/src/cli.ts detail <id-or-/jobs/adverts/url>
```

The vacancy body is the HTML under "Vacancy Details". JSON-LD on the page truncates the description, so it is only a fallback for company and date.

### Self-test

`laboratory` in `Cape Town` over 30 days. `medical scientist` is a real zero on this board often enough that it would make a healthy parser look broken. The canary is the query that had cards.

## Examples

```bash
bun run .agents/skills/careers24-search/cli/src/cli.ts search -q "medical scientist" -l "Western Cape" --jobage 14 --format table
bun run .agents/skills/careers24-search/cli/src/cli.ts search -q laboratory -l "Cape Town" --jobage 7
bun run .agents/skills/careers24-search/cli/src/cli.ts search -q microbiology -l "Cape Town"
bun run .agents/skills/careers24-search/cli/src/cli.ts selftest
```

## Notes

No published scraper was found for Careers24; this parser was written against the live result cards (`div.job-card`, `data-id`, `/jobs/adverts/<id>-…`). Optional `HTTPS_PROXY` or `PORTAL_PROXY`.
