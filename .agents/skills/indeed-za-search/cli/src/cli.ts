#!/usr/bin/env bun
// Indeed South Africa (za.indeed.com) via Indeed's public GraphQL API.
// Personal use. No login, no user API key, no stored cookies.
// Search logic follows JobSpy (MIT): country ZA, logged-out app client.

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail, type DetailOpts } from "./commands/detail.js"
import { runSelfTest } from "./commands/selftest.js"
import { DEFAULT_LOCATION } from "./helpers.js"
import { writeError } from "./text.js"

interface Flags {
  _: string[]
  [key: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", l: "location", n: "limit" }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--") continue
    if (arg.startsWith("--") || (arg.startsWith("-") && arg !== "-")) {
      const body = arg.replace(/^-+/, "")
      const eq = body.indexOf("=")
      const rawKey = eq === -1 ? body : body.slice(0, eq)
      const key = alias[rawKey] ?? rawKey
      if (eq !== -1) {
        flags[key] = body.slice(eq + 1)
        continue
      }
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-")) flags[key] = true
      else {
        flags[key] = next
        i++
      }
    } else {
      ;(flags._ as string[]).push(arg)
    }
  }
  return flags
}

const HELP = `indeed-za-cli — search jobs on Indeed South Africa

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]
  bun run src/cli.ts selftest

SEARCH FLAGS
  --query, -q <text>     Keywords. Required.
  --location, -l <text>  Place. Default: ${DEFAULT_LOCATION}
  --jobage <days>        Posted within N days. Default: 7
  --page <n>             1-indexed page. Default 1
  --limit, -n <n>        Cap results. Default 15
  --format <fmt>         json (default) | table | plain
  --selftest             Run the health check instead of this search

Self-test runs a known query and exits 1 unless parsed title, company,
location, date, url and snippet are populated. A real empty market is
exit 0 with meta.outcome "empty". A block, captcha, 429 or parse failure
is exit 1. An empty list is never used to hide those.

Personal use. Indeed's HTML search returns a captcha here; this CLI uses
the public GraphQL API documented in url-reference.md.
`

const KNOWN: Record<string, Set<string>> = {
  search: new Set(["query", "location", "jobage", "page", "limit", "format", "selftest", "help", "h"]),
  detail: new Set(["format", "help", "h"]),
  selftest: new Set(["help", "h"]),
}

function bad(error: string, code: string): number {
  writeError(error, code)
  return 1
}

function parseIntFlag(name: string, raw: string | boolean | string[]): number | null {
  const val = typeof raw === "string" ? Number(raw.trim()) : NaN
  if (!Number.isInteger(val) || val < 1) {
    bad(`--${name} must be a whole number of at least 1, got "${raw}"`, "BAD_ARG")
    return null
  }
  return val
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2)
  const flags = parseFlags(argv)
  const cmd = (flags._ as string[])[0]
  if (!cmd || flags.help || flags.h || cmd === "--help" || cmd === "-h") {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }
  if (cmd === "selftest" || flags.selftest === true) return runSelfTest()
  const known = KNOWN[cmd]
  if (!known) return bad(`Unknown command "${cmd}"`, "BAD_CMD")
  for (const key of Object.keys(flags)) {
    if (key === "_" || known.has(key)) continue
    return bad(`unknown flag --${key} for '${cmd}'. See --help`, "UNKNOWN_FLAG")
  }
  if (cmd === "search") {
    if (flags.query !== undefined && (typeof flags.query !== "string" || !flags.query.trim())) {
      return bad("--query requires a non-empty value", "BAD_ARG")
    }
    if (typeof flags.query !== "string") return bad("--query is required", "BAD_ARG")
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return bad(`--format must be json|table|plain, got "${fmt}"`, "BAD_ARG")
    const location = typeof flags.location === "string" && flags.location.trim() ? flags.location.trim() : DEFAULT_LOCATION
    let jobage = 7
    let page = 1
    let limit = 15
    if (flags.jobage !== undefined) {
      const value = parseIntFlag("jobage", flags.jobage)
      if (value === null) return 1
      jobage = value
    }
    if (flags.page !== undefined) {
      const value = parseIntFlag("page", flags.page)
      if (value === null) return 1
      page = value
    }
    if (flags.limit !== undefined) {
      const value = parseIntFlag("limit", flags.limit)
      if (value === null) return 1
      limit = value
    }
    const opts: SearchOpts = { query: flags.query, location, jobage, page, limit, format: fmt as SearchOpts["format"] }
    return runSearch(opts)
  }
  const id = (flags._ as string[])[1]
  if (!id) return bad("detail requires an <id|url>", "NO_ID")
  const fmt = flags.format !== undefined ? String(flags.format) : "json"
  if (!["json", "plain"].includes(fmt)) return bad(`--format must be json|plain, got "${fmt}"`, "BAD_ARG")
  const opts: DetailOpts = { id, format: fmt as DetailOpts["format"] }
  return runDetail(opts)
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    writeError(error instanceof Error ? error.message : String(error), "INTERNAL_ERROR")
    process.exit(1)
  })
