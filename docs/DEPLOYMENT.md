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
