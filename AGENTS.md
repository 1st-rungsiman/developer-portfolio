# Repository guidance

- Keep `public/` as the source of the existing Cloudflare portfolio.
- Use `app/` for React and `server/` for the Worker and versioned API.
- Add a numbered migration for D1 schema changes. Preserve legacy tables.
- Scope every tenant query by the authenticated workspace. Derive workspace
  identifiers and permissions server-side.
- Validate mutations, use integer minor units for money, and use atomic
  statements or D1 batches for multi-step business changes.
- Run the README checks before opening or updating the release PR.
