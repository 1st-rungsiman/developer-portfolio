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
