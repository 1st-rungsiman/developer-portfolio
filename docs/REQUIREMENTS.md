# Enterprise Portfolio V4 requirements

| Requirement | Status | Evidence |
| --- | --- | --- |
| Preserve portfolio profile, contact, services and seven case studies | Tested | Browser portfolio regression |
| React, TypeScript, Vite, Tailwind, shadcn/ui, router, query, table and forms | Tested | Type check, production build and browser tests |
| Hono, Drizzle, Cloudflare Worker and D1 migrations | Tested locally | Worker dry-run, D1 tests and seven additive migrations |
| Navigation, breadcrumbs, role selector, profile and notifications | Implemented | Suite header, sidebar, Overview and notification routes |
| Thai and English navigation, forms and status copy | Tested on representative routes | Locale switch and browser journeys |
| Tables, search, sorting, filtering and pagination | Implemented | Directory and module listing routes |
| Create, detail, edit and delete screens | Tested on representative records | Directory CRUD, financial entries, products, tickets, knowledge base and endpoints |
| Bulk actions and CSV export | Tested | Atomic versioned directory deletion and CSV export |
| Demo workspace, sample data, user management, departments and master data | Tested | Session bootstrap, workspace CRUD and reset tests |
| Admin, Manager, Staff and Viewer permissions | Tested on representative routes | Permission and workflow integration tests |
| Cookie, CSRF, origin enforcement, validation and audit | Tested on representative routes | Security and directory integration tests |
| Isolated workspace queries and concurrency | Tested | Scoped CRUD, approvals, stock transfer, posting and retry cases |
| Expiration, cleanup, rate limiting and quotas | Implemented | Expired-row cleanup tested in SQLite; quota policies on Worker |
| Finance dashboard, accounts, categories and departments | Implemented | D1 ledger and monthly report, account/category directories |
| Transactions, approvals, posting, reversal and payment allocation | Tested | Posting race, immutability, linked reversal and payment cap tests |
| Account transfers, budgets and reports | Implemented | Single-entry transfer and budget usage reports |
| Financial CSV import and export | Tested | Validation, atomic rollback and export sanitization tests |
| Inventory product, SKU, category, supplier and warehouse management | Tested on representative records | Database and inventory integration |
| Receipt, issue, transfer, adjustment and stock count | Tested on representative movements | Competing transfers, stale counts and browser receipt |
| Stock cards, low-stock alerts and reports | Implemented | Movement history and reorder-point dashboard |
| My requests, my approvals, requests and request types | Implemented | Approval queue filtering and edit screens |
| Approval matrix, thresholds, versions and sequential/parallel steps | Tested | Saved version, threshold and stage integration tests |
| Approval lifecycle, history, delegation and SLA | Tested on representative transitions | Request timeline, duplicate decision and delegation tests |
| IT incidents, requests, bugs, tickets and assignment | Tested on representative tickets | Ticket API, assignment and browser creation |
| Kanban, priority matrix, SLA and reports | Tested on representative tickets | Board regression and nine-case priority unit test |
| Comments, internal notes, root cause, resolution, reopen and knowledge base | Tested on representative operations | Note isolation, mandatory resolution and preserved history |
| Registered endpoint management and internal playground | Tested | Approved internal dispatch, invalid target and JSON viewer |
| Integration logs, history, retries, webhook and correlation | Tested | Failed request/child retry, duplicate retry check and status verification |
| OpenAPI, success-rate and latency reports | Tested on representative output | OpenAPI endpoint and report test |
| Responsive, accessibility and regression checks | Tested | Seven Suite routes at 390, 820 and 1440 px; scoped axe WCAG checks |
| Real PNG social preview and SEO | Tested | PNG bytes and dimensions, OG metadata, public deep links |
| Unit, database, integration, browser and smoke tooling | Tested locally | See [test results](TEST_RESULTS.md) |
| GitHub Actions and release review | Implemented | Quality workflow configured and draft PR open |
| Production D1 migrations and Cloudflare deployment | Blocked | Wrangler session lacks authenticated Cloudflare access |
| V4 production smoke and account free-tier verification | Blocked | Requires approved production deployment and Cloudflare account access |

All five applications use the versioned Worker API and local D1 in tests.
Group-level implementation statuses do not imply exhaustive branch coverage.
