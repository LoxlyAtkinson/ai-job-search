# pnet-cli

```bash
bun install
bun run src/cli.ts search -q "medical scientist" -l "Cape Town" --jobage 7 --format table
bun run src/cli.ts selftest
```

Needs `python3` on `PATH` for the HTTP GET. Bun's own client hangs on pnet.co.za. See `../url-reference.md`.

No login. Optional `HTTPS_PROXY` or `PORTAL_PROXY`.
