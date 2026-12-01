# Enterprise Portfolio V4

Baseline: `c8c2d73` on main. Cloudflare serves `public/` via `worker.js`.
The public page contains five demo cards, seven case studies, the profile,
services, and contact information. The root-level copy and its file-based
Playwright test do not exercise the deployed D1 API. Existing D1 records
are in `demo_records`, created lazily by the Worker.

| Phase | Status |
| --- | --- |
| 1 Foundation | Implemented and tested locally |
| 2 Financial management | Implemented and tested locally |
| 3 Inventory | Implemented and tested locally |
| 4 Approvals | Implemented and tested locally |
| 5 Service desk | Implemented and tested locally |
| 6 API management | Implemented and tested locally |
| 7 QA and release | Local QA verified; production release blocked on Cloudflare authorization |

V4 uses additive migrations and separate tables. Release requires a passing
PR, any required approvals, Cloudflare migration and deployment verification.
