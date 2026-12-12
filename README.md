# envdiff

Compare two environment files and see exactly what changed — without printing
a secret.

Every deploy means the environment file drifts, and a missing key in
production is discovered the ugly way. `envdiff` catches the drift before the
deploy does, and it never prints a secret while doing it.

Zero dependencies. Node built-ins only.

```bash
envdiff .env.production .env.staging
```

```
STATUS     KEY                      VALUE
---------  -----------------------  ------------------------------------------
changed    API_KEY                  (hidden) -> (hidden)
added      CACHE_TTL_SECONDS        120
unchanged  DATABASE_URL             postgres://app:app@db.internal:5432/ledger
changed    FEATURE_FLAGS            search,exports -> search,exports,webhooks
added      LEGACY_ENDPOINT_ENABLED  false
changed    LOG_LEVEL                info -> debug
unchanged  NODE_ENV                 production
unchanged  PORT                     3000
unchanged  REDIS_URL                redis://cache.internal:6379
unchanged  SESSION_SECRET           (hidden)
changed    STRIPE_SECRET            (hidden) -> (hidden)
unchanged  UPSTREAM_TIMEOUT_MS      30000
changed    WORKERS                  4 -> 8

2 added, 0 removed, 5 changed, 6 unchanged
```

## Install

```bash
git clone https://github.com/Adeyanju-Adeola24/envdiff.git
cd envdiff
node src/cli.js --help
```

Or put it on your path:

```bash
npm link
envdiff --help
```

There is nothing to install — no dependencies, no lockfile, no build step. It
starts instantly.

## Use

```
envdiff <before> <after> [options]

  <before>        first .env file  (use "-" to read stdin)
  <after>         second .env file (use "-" to read stdin)

  --format <fmt>    table (default), json or dotenv
  --merged          write the merged .env result to stdout
  --show-secrets    print secret values (they are masked by default)
  --strict          treat a removed key as a failure too
  -h, --help        show the help
  -v, --version     show the version
```

Either side can be `-`, so you can pipe a file straight out of your deploy
script:

```bash
cat .env.production | envdiff - .env.staging
```

## Exit codes

| Code | Meaning |
|---|---|
| `0` | no drift — nothing was added and nothing changed |
| `1` | drift found (a key added or changed), or a removed key with `--strict` |
| `2` | usage error, or a file that could not be read |

A removed key on its own is reported but does not fail the default check —
removing a variable is often deliberate. `--strict` makes removals fatal too,
which is what you want in a pipeline that must never lose a variable.

## Secrets

A key whose name contains `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `PASSWD`,
`PWD`, `CREDENTIAL`, `PRIVATE`, `AUTH`, `SALT`, `CERT`, `SIGNATURE`,
`APIKEY`, `ACCESS` or `DSN` is treated as sensitive.

Its value is never printed — not in the table, not in the JSON, not in the
merged file. The key still shows its status, so you can see *that* a secret
changed without seeing what it changed to.

```bash
envdiff before.env after.env --show-secrets
# envdiff: warning: secret values are shown — do not share this output
```

The warning goes to standard error, so piping the table into a file stays
clean.

## Formats

**`table`** (default) — every key in alphabetical order with a status of
`added`, `removed`, `changed` or `unchanged`, then a summary line.

**`json`** — for a CI job. The same data with a `summary` object, a
`differences` flag and a `warnings` array.

```bash
envdiff before.env after.env --format json
```

```json
{
  "tool": "envdiff",
  "version": "1.0.0",
  "summary": { "added": 2, "removed": 0, "changed": 5, "unchanged": 6 },
  "differences": true,
  "entries": [
    {
      "key": "API_KEY",
      "status": "changed",
      "secret": true,
      "before": "(hidden)",
      "after": "(hidden)"
    }
  ]
}
```

**`dotenv`** (or `--merged`) — the merged file. The after value wins, a
changed key gets a `# changed` comment above it, and a removed key is kept as
a commented-out line.

```bash
envdiff before.env after.env --merged > merged.env
```

```
# merged by envdiff — the after file wins
# changed
API_KEY="(hidden)" (secret masked)
CACHE_TTL_SECONDS=120
# changed
LOG_LEVEL=debug
NODE_ENV=production
# OLD_ENDPOINT=https://old.example
```

A masked secret stays commented out, so a merged file can never be mistaken
for a deployable one by accident. Use `--show-secrets` to write the real
values.

## Parsing rules

- `KEY=value` and `export KEY=value` are both accepted.
- Single-quoted, double-quoted and bare values. Quotes are stripped before
  comparing, so `KEY="x"` and `KEY=x` are the same value.
- `\n`, `\t` and `\\` are decoded inside double quotes.
- Blank lines and `#` comments are ignored; an inline `# comment` after a
  bare value is stripped.
- Whitespace around the key, the `=` and the value is trimmed.
- A line with no `=` is reported as a parse warning on standard error — never
  a crash.
- CRLF line endings, a byte order mark and duplicate keys are all handled. The
  last value wins for a duplicate key and a warning says so.

## CI

```yaml
- name: Check environment drift
  run: envdiff .env.production .env.staging --strict
```

The exit code is the whole contract: `0` pass, `1` drift, `2` something is
wrong with the command itself.

## Tests

```bash
npm test
```

77 tests across the parser, the comparator, secret masking, all three output
formats and the real command line — including its exit codes, its stdin
handling and its error messages.

## Example files

`examples/prod.env.example` and `examples/staging.env.example` are made-up
environment files used by the demo and by the docs page. Every value in them
is fake.

## License

MIT
