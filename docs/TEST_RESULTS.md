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

## Phase 2

Local finance integration verified integer validation, workspace-scoped
account references, approval and posting order, concurrency conflicts,
posted-entry immutability, payment allocation, reversal, demo reset, and
CSV rollback. Browser automation created a draft using the Staff role.

- Vitest: 5 passed.
- Playwright: 5 passed.
- Local D1: `0002_finance.sql` and `0003_finance_payments.sql` applied.

## Phase 3

- Vitest: 5 passed.
- Playwright: 7 passed, including duplicate SKU, atomic competing transfers,
  stale stock count rejection, reset, and a browser receipt.
- Local D1: `0004_inventory.sql` applied.

## Phase 4

- Vitest: 5 passed.
- Playwright: 9 passed, including sequential and parallel steps,
  version snapshots, self and duplicate approval rejection, delegation,
  return and resubmit, cancellation and a browser submission.
- Local D1: `0005_approvals.sql` applied.

## Phase 5

- Vitest: 6 passed, including the nine-case priority matrix.
- Playwright: 11 passed, including assignment validation, mandatory root
  cause and resolution, reopen history, internal-note access, ticket creation,
  and Kanban navigation.
- Local D1: `0006_service_desk.sql` applied in fresh test databases.

## Phase 6

- Vitest: 6 passed.
- Playwright: 13 passed, including internal dispatch, rejection of an
  unapproved target or payload, correlated retry, duplicate retry rejection,
  reporting, OpenAPI availability, and a browser playground run.
- Local D1: `0007_integrations.sql` applied.

## Phase 7 release candidate

| Gate | Evidence |
| --- | --- |
| TypeScript and ESLint | Passed |
| Vitest | 8 passed across four test files |
| Workerd and D1 integration | 10 passed |
| Chromium browser tests | 8 passed |
| Responsive and accessibility | Seven Suite routes; 390, 820 and 1440 px; scoped axe WCAG checks |
| Database migrations | 0001–0007 applied locally; legacy data preservation verified |
| Vite build and Wrangler dry-run | Passed |
| Production dependency audit | Zero reported vulnerabilities |
| Production smoke script rehearsal | Passed against the local Worker |
| Existing production health | `/api/health` returned HTTP 200 and connected D1 |
| V4 production health | `/api/v1/health` returned HTTP 404 before release |
| Production migration and deploy | Blocked. Wrangler reported an unauthenticated session |

The bundler reported non-fatal module directive and chunk size warnings.
The scoped axe checks do not replace manual assistive technology testing.
