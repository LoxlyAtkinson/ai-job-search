---
name: careerjunction-search
version: 1.0.0
description: >
  Search CareerJunction (careerjunction.co.za) for South African jobs in the
  Western Cape, Cape Town, and other listed areas. Use for vakatures, werk soek,
  loopbane, scientist, laboratory, and medical roles. Trigger phrases:
  CareerJunction jobs, careerjunction.co.za, CareerJunction Western Cape.
context: fork
allowed-tools: Bash(bun run .agents/skills/careerjunction-search/cli/src/cli.ts *)
---

# CareerJunction search

Public HTML results. No login and no cookies. Default place: **Western Cape** (area id 16149). `Cape Town` is the Cape Town Region id 16464, which is narrower.

`robots.txt` allows `/` except a few profile paths.

An unknown place name exits 1 with `BAD_LOCATION` and the names the form actually offers. It does not fall back to a national search.

The results page says "No jobs were found to match your criteria." when the search is empty. That is exit 0 and `outcome: empty`. Cards without a title and job id, or a page with neither cards nor that sentence, are exit 1.

`--page` greater than 1 is exit 1 (`UNSUPPORTED`). The HTML exposes a page size (`PerPage`, up to 50) and no page index. Raise `--limit` instead.

## Commands

```bash
bun run .agents/skills/careerjunction-search/cli/src/cli.ts search -q scientist [flags]
```

Query syntax: keywords are sent as the `keywords` parameter. Quoting was not verified against a reported total. `OR` is not an operator.

- `--location` / `-l` — a name from the public form, or a numeric area id. Default `Western Cape`.
- `--jobage` — cards whose "Posted" date is older are dropped. Default 7. Undated cards are kept with `date: null`.
- `--limit` — also the page size, capped at 50. Default 15.
- `--format`, `--selftest`.

### Detail

Pass the `.aspx` url from search. The body is `job-details-description`. A bare numeric id builds `/job-<id>.aspx`, which may 404; prefer the url.

### Self-test

`scientist` in `Western Cape` over 45 days. `medical scientist` in the Cape Town Region was a confirmed empty page, so it is not the canary.

## Examples

```bash
bun run .agents/skills/careerjunction-search/cli/src/cli.ts search -q "medical scientist" -l "Western Cape" --jobage 14 --format table
bun run .agents/skills/careerjunction-search/cli/src/cli.ts search -q scientist -l "Cape Town" --jobage 30
bun run .agents/skills/careerjunction-search/cli/src/cli.ts search -q laboratory -l "Western Cape"
bun run .agents/skills/careerjunction-search/cli/src/cli.ts selftest
```

## Notes

No published scraper was found. The location ids were read from the search form on the results page. Optional `HTTPS_PROXY` or `PORTAL_PROXY`.
