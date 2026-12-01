# Architecture

The existing static portfolio and the V4 frontend share Vite's output
directory. Cloudflare serves the portfolio directly. The Worker routes
`/suite/*` to the application entry and `/api/v1/*` to Hono.

React Router owns deep links. TanStack Query handles fetching and cache
invalidation. TanStack Table renders server-paginated master data. The Worker
validates request bodies with Zod and uses Drizzle and D1 prepared statements.
Mutations that affect both a record and its audit entry use a D1 batch.
