---
name: pnet-search
version: 1.0.0
description: >
  Search PNet (pnet.co.za) for South African jobs, especially the Western Cape and
  Cape Town. Use for vakatures, werk soek, loopbane, medical scientist, laboratory,
  and microbiology. Trigger phrases: PNet jobs, pnet.co.za, PNet Cape Town, PNet Western Cape.
context: fork
allowed-tools: Bash(bun run .agents/skills/pnet-search/cli/src/cli.ts *)
---

# PNet search

Public HTML search on [PNet](https://www.pnet.co.za). No login and no cookies. Default place: **Western Cape**.

## Personal use

`robots.txt` allows `/jobs/<keywords>/in-<place>` and disallows `/jobs/*?*` except a single `?q=` parameter. `--jobage` of 1 or 7 adds `ag=age_1` or `ag=age_7`, which is a query string the robots file disallows. This fork uses it for a weekly personal search. Do not crawl the board.

Bun's HTTP client and curl hang on `www.pnet.co.za` from the network used to build this CLI (no bytes within 20s). Python's `urllib`, which this repo already depends on, returns the page. The CLI shells out to `python3` for the GET only.

PNet mixes "semantic" matches from other provinces into a Cape Town search. Cards whose location is outside the place you asked for are dropped. If every card is out of area, the exit code is still 0 and `outcome` is `empty`, with a note that says how many cards were parsed. A missing result list, a positive total with zero parsed cards, a 403, or a 429 after retries is exit 1.

## Commands

```bash
bun run .agents/skills/pnet-search/cli/src/cli.ts search -q "medical scientist" [flags]
```

Query syntax: keywords are slugified into the path (`medical scientist` becomes `medical-scientist`). Quotes and `OR` are not operators.

- `--location` / `-l` — default `Western Cape` (`in-western-cape`). `Cape Town` becomes `in-cape-town`.
- `--jobage` — default 7. Only 1-day and 7-day facets exist; wider windows are filtered on the page.
- `--page`, `--limit` (default 15), `--format json|table|plain`, `--selftest`.

### Detail

Pass the `url` from search, or a `jobs--…-<id>-inline.html` link. The description is the JobPosting JSON-LD on that page.

### Self-test

`medical scientist` in `Cape Town` over 30 days. Exits 1 unless title, company, location, date, url, and snippet are populated.

## Examples

```bash
bun run .agents/skills/pnet-search/cli/src/cli.ts search -q "medical scientist" -l "Cape Town" --jobage 7 --format table
bun run .agents/skills/pnet-search/cli/src/cli.ts search -q laboratory -l "Western Cape" --jobage 14
bun run .agents/skills/pnet-search/cli/src/cli.ts search -q microbiology -l "Cape Town"
bun run .agents/skills/pnet-search/cli/src/cli.ts selftest
```

## Notes

There is no JobSpy scraper for PNet. Optional proxy: `HTTPS_PROXY` or `PORTAL_PROXY` (passed into Python's opener).
