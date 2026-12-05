# linkedin-cli

```bash
bun install
bun run src/cli.ts search -q "medical scientist" -l "Cape Town, Western Cape, South Africa" --jobage 7 --format table
bun run src/cli.ts selftest
```

Personal use only. LinkedIn's terms prohibit automated access. No login and no cookies. Optional `HTTPS_PROXY` or `PORTAL_PROXY`.

Guest search logic follows JobSpy (MIT). See `../url-reference.md`.
