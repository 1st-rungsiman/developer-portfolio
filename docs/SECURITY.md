# Security

V4 stores a hash of an opaque session token in D1. The browser receives an
HttpOnly, Secure, SameSite=Strict host cookie. Sessions expire after eight
hours. Cron removes expired workspaces in batches.

Writes require same-origin requests. Authenticated writes also require a
CSRF token and server-side role policy. Prepared arguments bind submitted
values. React renders directory data as text. The API limits mutation rate,
request body size, and record counts. Business responses avoid raw database
errors.

The legacy API is still available for the existing portfolio demos. Its
workspace cookie and retention model predate V4. Production review must cover
both APIs before release.

API Management dispatches through a fixed registry of in-process handlers.
It accepts no user URL, hostname, custom header, or credential. Run records
store only validated JSON and generated response values. Retries use the same
workspace-scoped registry, and audit logs omit raw input, cookies and headers.

The Suite HTML includes a same-origin Content Security Policy. API responses
disable caching and framing. Structured mutation and error events record
status, duration and request ID without logging submitted data. The
production dependency audit reported zero advisories at release-candidate
verification. The legacy API remains a documented compatibility surface,
with independent session and retention semantics.
