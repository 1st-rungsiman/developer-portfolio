import { Hono } from 'hono'
import { z } from 'zod'
import { drizzle } from 'drizzle-orm/d1'
import { workspaces } from './schema'
import { finance } from './finance'
import { inventory } from './inventory'
import { approvals } from './approvals'
import { desk } from './desk'
import { integrations } from './integrations'
import { openapi } from './openapi'
import legacy from '../worker.js'
import { audit, authenticate, createSession, error, input, ok, permit, roles, sameOrigin, seed } from './session'
import type { Env } from './session'

const api = new Hono<Env>().basePath('/api/v1')
api.use('*', async (c, next) => {
  c.set('requestId', crypto.randomUUID())
  c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Request-Id', c.get('requestId'))
  await next()
})
api.onError((e, c) => {
  console.error(JSON.stringify({ event: 'api_error', id: c.get('requestId'), type: e.name }))
  return error(c, 503, 'service_unavailable')
})
api.notFound(c => error(c, 404, 'not_found'))
api.use('*', sameOrigin)
api.get('/health', async c => {
  await drizzle(c.env.DB).select({ id: workspaces.id }).from(workspaces).limit(1)
  return ok(c, { database: 'connected' })
})
api.get('/openapi.json', c => c.json(openapi))
api.post('/session', createSession)
const workspace = new Hono<Env>()
workspace.use('*', authenticate)
workspace.get('/session', c => ok(c, c.get('session')))
workspace.put('/session/role', async c => {
  const result = await input(c, z.object({ role: roles }).strict())
  if (result.response) return result.response
  const session = c.get('session')
  await c.env.DB.prepare('UPDATE v4_workspaces SET role=? WHERE id=?').bind(result.data.role, session.id).run()
  return ok(c, { ...session, role: result.data.role })
})
workspace.post('/session/reset', permit('admin'), async c => {
  const { id } = c.get('session')
  const tables = ['v4_integration_runs','v4_integration_endpoints','v4_desk_tickets','v4_desk_articles','v4_desk_sla','v4_approval_requests','v4_approval_types','v4_approval_delegations','v4_inventory_movements','v4_inventory_products','v4_inventory_categories','v4_inventory_suppliers','v4_inventory_warehouses','v4_finance_payments','v4_finance_transactions','v4_finance_budgets','v4_finance_accounts','v4_finance_categories','v4_members','v4_departments','v4_master_data','v4_notifications','v4_audit']
  await c.env.DB.batch([
    ...tables.map(table => c.env.DB.prepare(`DELETE FROM ${table} WHERE workspace_id=?`).bind(id)),
    ...seed(c, id),
    c.env.DB.prepare("INSERT INTO v4_audit(workspace_id,actor,action,resource,record_id) VALUES(?,'admin','reset','workspace',?)").bind(id,id),
  ])
  return ok(c, { reset: true })
})
workspace.get('/notifications', async c => ok(c, (await c.env.DB.prepare(
  'SELECT id,message_key,read_at FROM v4_notifications WHERE workspace_id=? ORDER BY id'
).bind(c.get('session').id).all()).results))
workspace.put('/notifications/:id', async c => {
  const result = await c.env.DB.prepare('UPDATE v4_notifications SET read_at=unixepoch() WHERE workspace_id=? AND id=?')
    .bind(c.get('session').id, c.req.param('id')).run()
  return result.meta.changes ? ok(c, { read: true }) : error(c, 404, 'not_found')
})
workspace.get('/audit', permit('admin','manager'), async c => ok(c, (await c.env.DB.prepare(
  'SELECT id,actor,action,resource,record_id,occurred_at FROM v4_audit WHERE workspace_id=? ORDER BY id DESC LIMIT 100'
).bind(c.get('session').id).all()).results))

const name = z.string().trim().min(1).max(100)
const paging = z.object({
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  q: z.string().max(100).default(''),
  sort: z.enum(['asc','desc']).default('asc'),
})
const groups = [
  { route: 'departments', table: 'v4_departments' },
  { route: 'members', table: 'v4_members' },
  { route: 'master-data', table: 'v4_master_data' },
  { route: 'finance/accounts', table: 'v4_finance_accounts' },
  { route: 'finance/categories', table: 'v4_finance_categories' },
  { route: 'inventory/categories', table: 'v4_inventory_categories' },
  { route: 'inventory/suppliers', table: 'v4_inventory_suppliers' },
  { route: 'inventory/warehouses', table: 'v4_inventory_warehouses' },
]
for (const { route, table } of groups) {
  const path = '/' + route
  const member = route === 'members'
  const fields = member ? 'id,name,version,role,department_id' : 'id,name,version'
  const schema = z.object({ name, ...(member ? { role: roles, department_id: name.nullable() } : {}) })
  workspace.get(path, async c => {
    const result = paging.safeParse(c.req.query())
    if (!result.success) return error(c, 400, 'invalid_input')
    const { page, pageSize, q, sort } = result.data
    const id = c.get('session').id
    const where = 'WHERE workspace_id=? AND instr(lower(name),lower(?))>0'
    const filter = [id,q]
    const [rows, total] = await c.env.DB.batch([
      c.env.DB.prepare(`SELECT ${fields} FROM ${table} ${where} ORDER BY name ${sort},id LIMIT ? OFFSET ?`)
        .bind(...filter,pageSize,(page-1)*pageSize),
      c.env.DB.prepare(`SELECT COUNT(*) AS total FROM ${table} ${where}`).bind(...filter),
    ])
    return c.json({ data: rows.results, pagination: { page, pageSize, total: (total.results[0] as { total: number }).total }, requestId: c.get('requestId') })
  })
  workspace.get(path + '/:id', async c => {
    const row = await c.env.DB.prepare(`SELECT ${fields} FROM ${table} WHERE workspace_id=? AND id=?`)
      .bind(c.get('session').id, c.req.param('id')).first()
    return row ? ok(c, row) : error(c, 404, 'not_found')
  })
  workspace.post(path, permit('admin'), async c => {
    const result = await input(c, schema.strict())
    if (result.response) return result.response
    const id = crypto.randomUUID()
    const ws = c.get('session').id
    const body = result.data
    const cols = member ? ',role,department_id' : ''
    const bind = member ? [body.role,body.department_id] : []
    try {
      const [mutation] = await c.env.DB.batch([
        c.env.DB.prepare(`INSERT INTO ${table}(workspace_id,id,name${cols})
          SELECT ?,?,?${cols ? ',?,?' : ''} WHERE (SELECT COUNT(*) FROM ${table} WHERE workspace_id=?)<100`)
          .bind(ws,id,body.name,...bind,ws),
        audit(c,'create',route,id),
      ])
      return mutation.meta.changes ? ok(c, { id, version: 1 }, 201) : error(c, 429, 'quota_exceeded')
    } catch (e) {
      if (e instanceof Error && e.message.includes('constraint failed')) return error(c, 409, 'constraint_conflict')
      throw e
    }
  })
  workspace.put(path + '/:id', permit('admin'), async c => {
    const result = await input(c, schema.extend({ version: z.number().int().positive() }).strict())
    if (result.response) return result.response
    const { version, name } = result.data
    const id = c.req.param('id')!
    const cols = member ? ',role=?,department_id=?' : ''
    const bind = member ? [result.data.role,result.data.department_id] : []
    return mutate(c, c.env.DB.prepare(`UPDATE ${table} SET name=?,version=version+1${cols}
      WHERE workspace_id=? AND id=? AND version=?`).bind(name,...bind,c.get('session').id,id,version), 'update', route, id)
  })
  workspace.delete(path + '/:id', permit('admin'), async c => {
    const version = z.coerce.number().int().positive().safeParse(c.req.query('version'))
    if (!version.success) return error(c, 400, 'invalid_input')
    const id = c.req.param('id')!
    return mutate(c, c.env.DB.prepare(`DELETE FROM ${table} WHERE workspace_id=? AND id=? AND version=?`)
      .bind(c.get('session').id,id,version.data), 'delete', route, id)
  })
}
async function mutate(c: Parameters<typeof ok>[0], statement: D1PreparedStatement, action: string, route: string, id: string) {
  try {
    const [result] = await c.env.DB.batch([statement,audit(c,action,route,id)])
    return result.meta.changes ? ok(c, { id }) : error(c, 409, 'stale_record')
  } catch (e) {
    if (e instanceof Error && e.message.includes('constraint failed')) return error(c, 409, 'constraint_conflict')
    throw e
  }
}
workspace.route('/', finance)
workspace.route('/', inventory)
workspace.route('/', approvals)
workspace.route('/', desk)
workspace.route('/', integrations)
api.route('/', workspace)

export default {
  fetch(request: Request, env: Env['Bindings'], ctx: ExecutionContext) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/v1/')) return api.fetch(request,env,ctx)
    if (url.pathname === '/suite' || url.pathname.startsWith('/suite/')) {
      return env.ASSETS.fetch(new Request(new URL('/enterprise.html', url), request))
    }
    if (url.pathname === '/') return env.ASSETS.fetch(new Request(new URL('/index.html', url), request))
    return legacy.fetch(request,env)
  },
  async scheduled(_event: ScheduledController, env: Env['Bindings']) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM v4_workspaces WHERE id IN (SELECT id FROM v4_workspaces WHERE expires_at<=unixepoch() ORDER BY expires_at LIMIT 25)'),
      env.DB.prepare('DELETE FROM v4_rate_limits WHERE bucket<unixepoch()/60-60'),
    ])
  },
}
