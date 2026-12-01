# API specification

All paths are relative to `/api/v1`. Successful responses contain `data` and
`requestId`. Lists can include `pagination` with `page`, `pageSize`, and
`total`. Failures include `error.code`, optional `error.details`, and
`requestId`.

| Methods | Paths | Access |
| --- | --- | --- |
| GET | `/health` | Public schema readiness |
| POST | `/session` | Same-origin bootstrap |
| GET | `/session` | Active demo session |
| PUT | `/session/role` | Active demo session, demo role selection |
| POST | `/session/reset` | Admin |
| GET | `/departments`, `/members`, `/master-data` and their record routes | All active demo roles |
| POST, PUT, DELETE | The corresponding collection or record routes | Admin |
| GET, PUT | `/notifications` and `/notifications/{id}` | All active demo roles |
| GET | `/audit` | Admin, Manager |

Authenticated write requests require the same origin and `X-CSRF-Token`.
Updates require the current record version in JSON. Deletes require it
as the `version` query parameter.

## Financial management

| Methods | Paths |
| --- | --- |
| GET | `/finance/report`, `/finance/transactions`, `/finance/transactions/{id}` |
| POST, PUT, DELETE | Transaction collection or record paths |
| POST | `/finance/transactions/{id}/{submit,approve,post,reverse}` |
| GET, POST | `/finance/transactions/{id}/payments` |
| POST, PUT, DELETE | `/finance/budgets` and record paths |
| GET, POST | `/finance/csv` |
| GET, POST, PUT, DELETE | `/finance/accounts`, `/finance/categories` and record paths |

## Inventory

Product CRUD is available at `/inventory/products`. Categories, suppliers
and warehouses have their own directory routes. `POST /inventory/movements`
records a receipt, issue, transfer, adjustment or count. `GET /inventory/stock/{id}`
returns warehouse balances and history. `GET /inventory/report` summarizes
stock and reorder point by SKU.

## Approval workflow

`/approvals/requests` supports lists, drafts and versioned updates. Query
`view=mine` for the current requester's work or `view=inbox` for active
assigned approval tasks. Detail includes workflow version, tasks and events.
Action paths are `submit`, `approve`, `reject`, `return` and `cancel`.
A returned request can be submitted again. Manage request types via
`/approvals/types`, delegations via `/approvals/delegations`, and SLA
reporting via `/approvals/report`.

## Service desk

`/desk/tickets` supports a searchable, filtered and paginated queue.
Ticket actions are `start`, `resolve`, `close`, and `reopen`.
Assignments and comments have separate endpoints. `/desk/articles`
supports searchable knowledge base CRUD. `/desk/policies` exposes the
per-priority resolution time targets, and `/desk/report` summarizes outcomes.

## API management

The machine-readable OpenAPI 3.1 document is served at
`GET /api/v1/openapi.json`. Endpoint aliases are managed at
`/integrations/endpoints`. `/integrations/targets` exposes the
fixed internal dispatch registry. Submit an alias ID and the documented
JSON object to `/integrations/playground`. The outer response records the
execution and includes the actual status returned by the demo target.
`/integrations/runs` lists executions and provides detailed JSON,
correlation and retry history. `/integrations/report` aggregates execution
metrics.
