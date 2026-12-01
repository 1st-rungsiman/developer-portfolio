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
