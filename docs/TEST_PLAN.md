# Test plan

The local Worker test target applies the D1 migrations before starting.
Test separate browser contexts, role and CSRF enforcement, stale updates,
deletion, and retention. Verify portfolio sections and confirm the Suite
renders at mobile widths and switches languages.

Subsequent phases need database concurrency and rollback scenarios,
complete business workflow coverage, accessibility automation and
production smoke tests.

## Release gates

The CI sequence installs from the npm lockfile, checks TypeScript and lint rules,
runs Vitest and API integration, builds the frontend, runs Chromium E2E and
axe checks, and validates Worker packaging using Wrangler dry-run. Each
Playwright invocation uses a fresh local D1 directory.

After the approved production deployment, run:

```sh
SMOKE_ORIGIN=https://developer-portfolio.rungsiman-work.workers.dev npm run test:smoke
```

The smoke run creates two demo sessions, verifies CRUD and ownership,
checks all five domains, and resets the disposable workspaces.
