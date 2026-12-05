# indeed-za-cli

```bash
bun install
bun run src/cli.ts search -q "medical scientist" -l "Western Cape" --jobage 7 --format table
bun run src/cli.ts selftest
```

Zero runtime dependencies. Dev types only.

Indeed's HTML search returns a captcha from many networks. This CLI uses the public GraphQL API documented in `../url-reference.md`, following JobSpy (MIT). No login and no user API key. Optional `HTTPS_PROXY` or `PORTAL_PROXY`.
