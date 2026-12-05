#!/usr/bin/env bun
// CareerJunction.co.za search. Personal use. No login, no cookies.

import { runDetail, type DetailOpts } from "./commands/detail.js"
import { runSearch, type SearchOpts } from "./commands/search.js"
import { runSelfTest } from "./commands/selftest.js"
import { DEFAULT_LOCATION } from "./helpers.js"
import { writeError } from "./text.js"

interface Flags { _: string[]; [key: string]: string | boolean | string[] }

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
      if (eq !== -1) { flags[key] = body.slice(eq + 1); continue }
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-")) flags[key] = true
      else { flags[key] = next; i++ }
    } else (flags._ as string[]).push(arg)
  }
  return flags
}

const HELP = `careerjunction-cli — search jobs on CareerJunction.co.za

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url>
  bun run src/cli.ts selftest

SEARCH FLAGS
  --query, -q <text>     Keywords. Required. Slugified into the path.
  --location, -l <text>  Place. Default: ${DEFAULT_LOCATION}
  --jobage <days>        Client-side filter on the Posted date. Default 7. --page above 1 is rejected; use --limit up to 50.
  --page <n>             Default 1
  --limit, -n <n>        Default 15
  --format <fmt>         json | table | plain
  --selftest             Health check

Empty in-area results are exit 0 with meta.outcome "empty".
A block, transport failure, 429 or markup miss is exit 1.

Query syntax: keywords are sent as the keywords parameter. Quoting is not verified. OR is not an operator.
`

const KNOWN: Record<string, Set<string>> = {
  search: new Set(["query", "location", "jobage", "page", "limit", "format", "selftest", "help", "h"]),
  detail: new Set(["format", "help", "h"]),
  selftest: new Set(["help", "h"]),
}

function bad(error: string, code: string): number { writeError(error, code); return 1 }
function parseIntFlag(name: string, raw: string | boolean | string[]): number | null {
  const val = typeof raw === "string" ? Number(raw.trim()) : NaN
  if (!Number.isInteger(val) || val < 1) { bad(`--${name} must be a whole number of at least 1, got "${raw}"`, "BAD_ARG"); return null }
  return val
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2))
  const cmd = (flags._ as string[])[0]
  if (!cmd || flags.help || flags.h) { process.stdout.write(HELP); return cmd ? 0 : 1 }
  if (cmd === "selftest" || flags.selftest === true) return runSelfTest()
  const known = KNOWN[cmd]
  if (!known) return bad(`Unknown command "${cmd}"`, "BAD_CMD")
  for (const key of Object.keys(flags)) if (key !== "_" && !known.has(key)) return bad(`unknown flag --${key} for '${cmd}'. See --help`, "UNKNOWN_FLAG")
  if (cmd === "search") {
    if (typeof flags.query !== "string" || !flags.query.trim()) return bad("--query requires a non-empty value", "BAD_ARG")
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return bad(`--format must be json|table|plain, got "${fmt}"`, "BAD_ARG")
    const location = typeof flags.location === "string" && flags.location.trim() ? flags.location.trim() : DEFAULT_LOCATION
    let jobage = 7, page = 1, limit = 15
    if (flags.jobage !== undefined) { const v = parseIntFlag("jobage", flags.jobage); if (v === null) return 1; jobage = v }
    if (flags.page !== undefined) { const v = parseIntFlag("page", flags.page); if (v === null) return 1; page = v }
    if (flags.limit !== undefined) { const v = parseIntFlag("limit", flags.limit); if (v === null) return 1; limit = v }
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

main().then((code) => process.exit(code)).catch((error) => { writeError(error instanceof Error ? error.message : String(error), "INTERNAL_ERROR"); process.exit(1) })
