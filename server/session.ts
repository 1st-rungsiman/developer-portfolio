import { getCookie, setCookie } from 'hono/cookie'
import type { Context, MiddlewareHandler } from 'hono'
import { z } from 'zod'

export const roles = z.enum(['admin', 'manager', 'staff', 'viewer'])
export type Role = z.infer<typeof roles>
export type Session = { id: string; csrf: string; role: Role }
export type Env = {
  Bindings: { DB: D1Database; ASSETS: Fetcher }
  Variables: { session: Session; requestId: string }
}
export type ApiContext = Context<Env>
export const ok = (c: ApiContext, data: unknown, status: 200 | 201 = 200) =>
  c.json({ data, requestId: c.get('requestId') }, status)
export const error = (c: ApiContext, status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 503, code: string, details?: unknown) =>
  c.json({ error: { code, details }, requestId: c.get('requestId') }, status)

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

const cookieName = '__Host-portfolio-v4'
const lifetime = 8 * 3600
const write = (c: ApiContext, query: string, ...values: unknown[]) => c.env.DB.prepare(query).bind(...values)

export async function readSession(c: ApiContext) {
  const cookie = getCookie(c, cookieName)
  if (!cookie || !/^[0-9a-f-]{73}$/.test(cookie)) return null
  return write(c, 'SELECT id, csrf, role FROM v4_workspaces WHERE token_hash=? AND expires_at>unixepoch()',
    await digest(cookie)).first<Session>()
}

async function rate(c: ApiContext, scope: string, max: number) {
  return write(c, `INSERT INTO v4_rate_limits VALUES(?,unixepoch()/60,1)
    ON CONFLICT(scope,bucket) DO UPDATE SET count=count+1 WHERE count<?
    RETURNING count`, scope, max).first()
}

export async function createSession(c: ApiContext) {
  const existing = await readSession(c)
  if (existing) return ok(c, existing)
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  if (!await rate(c, await digest(ip), 20)) return error(c, 429, 'rate_limited')
  const token = crypto.randomUUID() + '-' + crypto.randomUUID()
  const session: Session = { id: crypto.randomUUID(), csrf: crypto.randomUUID(), role: 'admin' }
  await c.env.DB.batch([
    write(c, 'INSERT INTO v4_workspaces(id,token_hash,csrf,expires_at) VALUES(?,?,?,unixepoch()+?)',
      session.id, await digest(token), session.csrf, lifetime),
    ...seed(c, session.id),
  ])
  setCookie(c, cookieName, token, { path: '/', secure: true, httpOnly: true, sameSite: 'Strict', maxAge: lifetime })
  return ok(c, session, 201)
}

export function seed(c: ApiContext, id: string) {
  return [
    write(c, 'INSERT INTO v4_departments(workspace_id,id,name) VALUES(?,?,?),(?,?,?)',
      id, 'operations', 'Operations', id, 'technology', 'Technology'),
    write(c, `INSERT INTO v4_members(workspace_id,id,name,department_id,role) VALUES
      (?,'admin','Demo Admin','technology','admin'),(?,'manager','Demo Manager','operations','manager'),
      (?,'staff','Demo Staff','operations','staff'),(?,'viewer','Demo Viewer','technology','viewer')`, id, id, id, id),
    write(c, 'INSERT INTO v4_master_data(workspace_id,id,name) VALUES(?,?,?)', id, 'office', 'Office supplies'),
    write(c, "INSERT INTO v4_finance_accounts(workspace_id,id,name) VALUES(?,'cash','Cash'),(?,'bank','Bank')", id,id),
    write(c, "INSERT INTO v4_finance_categories(workspace_id,id,name) VALUES(?,'sales','Sales'),(?,'supplies','Supplies')", id,id),
    write(c, `INSERT INTO v4_finance_transactions
      (workspace_id,id,memo,amount_minor,source_id,destination_id,category_id,department_id,accounting_date,state,posted_at)
      VALUES (?,'sample-income','Sample income',2500000,NULL,'bank','sales','operations',date('now'),'posted',unixepoch()),
             (?,'sample-expense','Sample expense',300000,'bank',NULL,'supplies','operations',date('now'),'posted',unixepoch())`, id,id),
    write(c, "INSERT INTO v4_inventory_categories(workspace_id,id,name) VALUES(?,'peripherals','Peripherals')", id),
    write(c, "INSERT INTO v4_inventory_suppliers(workspace_id,id,name) VALUES(?,'sample-supplier','Sample supplier')", id),
    write(c, "INSERT INTO v4_inventory_warehouses(workspace_id,id,name) VALUES(?,'central','Central'),(?,'branch','Branch')", id,id),
    write(c, `INSERT INTO v4_inventory_products(workspace_id,id,name,sku,category_id,supplier_id,reorder_point)
      VALUES (?,'keyboard','Keyboard','KB-100','peripherals','sample-supplier',5),
             (?,'mouse','Mouse','MS-100','peripherals','sample-supplier',5)`,id,id),
    write(c, `INSERT INTO v4_inventory_movements(workspace_id,id,product_id,kind,to_id,quantity,reason)
      VALUES (?,?,'keyboard','receipt','central',12,'Opening stock'),(?,?,'mouse','receipt','central',3,'Opening stock')`,
      id,crypto.randomUUID(),id,crypto.randomUUID()),
    write(c, "INSERT INTO v4_approval_types(workspace_id,id,name) VALUES(?,'purchase','Purchase request')", id),
    write(c, `INSERT INTO v4_approval_rules(workspace_id,type_id,workflow_version,minimum_minor,position,role,sla_hours)
      VALUES (?,'purchase',1,0,1,'manager',24),(?,'purchase',1,100000,1,'manager',24),
             (?,'purchase',1,100000,2,'admin',24)`, id,id,id),
    write(c, `INSERT INTO v4_approval_requests(workspace_id,id,type_id,title,description,amount_minor,requester)
      VALUES (?,'sample-purchase','purchase','Office supplies','Purchase supplies for the operations team',125000,'staff')`, id),
    write(c, `INSERT INTO v4_desk_sla(workspace_id,priority,resolution_hours)
      VALUES (?,1,4),(?,2,8),(?,3,24),(?,4,72)`,id,id,id,id),
    write(c, `INSERT INTO v4_desk_tickets(workspace_id,id,title,description,kind,impact,urgency,requester,due_at)
      VALUES (?,'sample-incident','Branch printer offline','The operations team cannot print order receipts','incident',3,3,'staff',unixepoch()+14400),
             (?,'sample-bug','Invoice total display','The dashboard rounds the displayed total incorrectly','bug',2,2,'staff',unixepoch()+86400)`, id,id),
    write(c, "INSERT INTO v4_desk_articles(workspace_id,id,title,body) VALUES(?,'printer','Check branch printer connectivity','Verify the power indicator, network cable and print queue. Record the results on the incident ticket.')", id),
    write(c, `INSERT INTO v4_integration_endpoints(workspace_id,id,name,target)
      VALUES (?,'health','Demo status','health'),(?,'inventory','Inventory summary','inventory'),(?,'webhook','Webhook simulator','webhook')`,id,id,id),
    write(c, 'INSERT INTO v4_notifications(workspace_id,id,message_key) VALUES(?,?,?)', id, 'welcome', 'welcome'),
  ]
}

export const sameOrigin: MiddlewareHandler<Env> = async (c, next) => {
  if (!['GET','HEAD'].includes(c.req.method) &&
      c.req.header('Origin') !== new URL(c.req.url).origin) return error(c, 403, 'invalid_origin')
  await next()
}

export const authenticate: MiddlewareHandler<Env> = async (c, next) => {
  const session = await readSession(c)
  if (!session) return error(c, 401, 'session_required')
  c.set('session', session)
  if (!['GET','HEAD'].includes(c.req.method)) {
    if (c.req.header('X-CSRF-Token') !== session.csrf) return error(c, 403, 'invalid_csrf')
    if (!await rate(c, session.id, 60)) return error(c, 429, 'rate_limited')
  }
  await next()
}

export const permit = (...allowed: Role[]): MiddlewareHandler<Env> => async (c, next) => {
  if (!allowed.includes(c.get('session').role)) return error(c, 403, 'forbidden')
  await next()
}

export async function input<T extends z.ZodType>(c: ApiContext, schema: T) {
  const reader = c.req.raw.body?.getReader()
  if (!reader) return { response: error(c, 400, 'invalid_json') } as const
  const decoder = new TextDecoder()
  let length = 0
  let raw = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    length += chunk.value.byteLength
    if (length > 32768) {
      await reader.cancel()
      return { response: error(c, 413, 'body_too_large') } as const
    }
    raw += decoder.decode(chunk.value, { stream: true })
  }
  let value: unknown
  try { value = JSON.parse(raw + decoder.decode()) }
  catch { return { response: error(c, 400, 'invalid_json') } as const }
  const parsed = schema.safeParse(value)
  if (!parsed.success) return { response: error(c, 400, 'invalid_input', parsed.error.issues.map(({path,code}) => ({ path, code }))) } as const
  return { data: parsed.data as z.infer<T> } as const
}

export function audit(c: ApiContext, action: string, resource: string, id: string) {
  const session = c.get('session')
  return write(c, `INSERT INTO v4_audit(workspace_id,actor,action,resource,record_id)
    SELECT ?,?,?,?,? WHERE changes()>0 AND (SELECT COUNT(*) FROM v4_audit WHERE workspace_id=?)<3000`,
    session.id, session.role, action, resource, id, session.id)
}
