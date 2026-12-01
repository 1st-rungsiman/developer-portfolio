# Rungsiman Boontot · Developer Portfolio

The Cloudflare Worker serves the existing portfolio at `/` and the
Enterprise V4 application at `/suite`. The V4 REST API uses `/api/v1`.
See [implementation status](docs/IMPLEMENTATION_STATUS.md) for release scope.

## Local development

Use Node 24 and run:

```sh
npm ci
npm run db:local
npm run dev
```

The migration targets a local D1 instance. No Cloudflare credentials are
needed for the local server. Use `http://localhost:8787/suite` for the demo.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e -- --grep-invert @api
npm run deploy:check
```

Cloudflare production deployment follows the approved main-branch release.
See [deployment](docs/DEPLOYMENT.md) for migration and verification steps.
