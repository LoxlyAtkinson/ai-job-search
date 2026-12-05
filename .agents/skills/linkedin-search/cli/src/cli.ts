#!/usr/bin/env bun
// LinkedIn public guest job search. Personal use only. No login, no cookies.

import { runDetail, type DetailOpts } from "./commands/detail.js"
import { runSearch, type SearchOpts } from "./commands/search.js"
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
    } else (flags._ as string[]).push(arg)
  }
  return flags
}

const HELP = `linkedin-cli — LinkedIn guest job search (logged out)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]
  bun run src/cli.ts selftest

SEARCH FLAGS
  --query, -q <text>     Keywords. Required.
  --location, -l <text>  Place. Default: ${DEFAULT_LOCATION}
  --jobage <days>        Posted within N days (f_TPR). Default: 7
  --page <n>             1-indexed page (10 results per page). Default 1
  --limit, -n <n>        Cap results. Default 10. Further pages wait ${2}s.
  --format <fmt>         json (default) | table | plain
  --selftest             Health check. Exits 1 if the known query has no populated cards.

A confirmed empty guest page is exit 0 with meta.outcome "empty".
A block, login wall, 429 or unexpected markup is exit 1.

Personal use only. LinkedIn's User Agreement prohibits scraping. Keep volume low.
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
  const flags = parseFlags(process.argv.slice(2))
  const cmd = (flags._ as string[])[0]
  if (!cmd || flags.help || flags.h) {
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
    if (typeof flags.query !== "string" || !flags.query.trim()) return bad("--query requires a non-empty value", "BAD_ARG")
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return bad(`--format must be json|table|plain, got "${fmt}"`, "BAD_ARG")
    const location = typeof flags.location === "string" && flags.location.trim() ? flags.location.trim() : DEFAULT_LOCATION
    let jobage = 7
    let page = 1
    let limit = 10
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

main().then((code) => process.exit(code)).catch((error) => {
  writeError(error instanceof Error ? error.message : String(error), "INTERNAL_ERROR")
  process.exit(1)
})
