# Test plan

The local Worker test target applies the D1 migrations before starting.
Test separate browser contexts, role and CSRF enforcement, stale updates,
deletion, and retention. Verify portfolio sections and confirm the Suite
renders at mobile widths and switches languages.

Subsequent phases need database concurrency and rollback scenarios,
complete business workflow coverage, accessibility automation and
production smoke tests.
