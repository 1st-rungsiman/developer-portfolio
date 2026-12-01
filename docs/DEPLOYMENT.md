# Deployment

Cloudflare Workers serves assets from `dist/`, which Vite builds by copying
the portfolio from `public/` and compiling the Suite entry. Wrangler uses the
existing `developer-portfolio-db` binding. Phase 1 migration is additive.

1. Confirm PR quality gates and required approvals.
2. Confirm the Cloudflare Workers Builds project uses Node 24 and that
   production deployments track main.
3. From the exact reviewed SHA, apply pending production migrations with
   `npx wrangler d1 migrations apply DB --remote` before deploying code
   that relies on the new schema.
4. Verify the main-branch deployment and inspect `/api/health`,
   `/api/v1/health`, portfolio metadata, and `/suite`.
5. Verify demo workspace creation and isolation with independent browser
   contexts, and exercise CRUD with disposable test data.

If deployment fails after an additive migration, roll back the Worker
version. Preserve the new tables for diagnosis and a subsequent deployment.

## Production account access

Authenticate Wrangler with the production account before running any remote
migration. Record approval and the exact reviewed SHA. Verify the account's
Workers plan and D1 usage before release. The branch uses Workers, its static
assets, Cron and the existing D1 binding. No paid service is provisioned by
the release.

After GitHub checks pass and the D1 migration succeeds, use the protected
main-branch merge to trigger Cloudflare's existing build and deploy. Run
`SMOKE_ORIGIN=https://developer-portfolio.rungsiman-work.workers.dev npm run test:smoke`
after the new Worker is active.
