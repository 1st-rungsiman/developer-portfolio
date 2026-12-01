# Test results

Phase 1 was tested with local Cloudflare Workerd and its D1 database.

| Check | Result |
| --- | --- |
| Type check and ESLint | Passed |
| Vitest | 2 passed |
| Playwright API integration | 1 passed |
| Chromium portfolio, routing, language and mobile layout | 1 passed |
| D1 migration `0001_workspace.sql` | Applied locally |
| Vite production build | Passed |
| Wrangler dry-run | Passed |
| Production deployment, migration and smoke tests | Pending |

The browser run used a local Chromium binary because the Playwright CDN
download was rejected by the execution environment.
