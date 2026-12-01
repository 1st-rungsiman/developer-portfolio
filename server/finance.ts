import { Hono } from 'hono'
import { z } from 'zod'
import { audit, error, input, ok, permit } from './session'
import type { ApiContext, Env } from './session'
import { csvCell, parseCsv } from './csv'

export const finance = new Hono<Env>().basePath('/finance')
const db = (c: ApiContext, sql: string, ...values: unknown[]) => c.env.DB.prepare(sql).bind(...values)
const workspace = (c: ApiContext) => c.get('session').id
const id = z.string().min(1).max(64)
const date = z.iso.date()
const amount = z.number().int().min(1).max(100_000_000_000)
const version = z.number().int().positive()
const fields = z.object({
  memo: z.string().trim().min(1).max(150),
  amount_minor: amount,
  source_id: id.nullable(),
  destination_id: id.nullable(),
  category_id: id.nullable(),
  department_id: id.nullable(),
  payment_reference: z.string().trim().min(1).max(80).nullable(),
  accounting_date: date,
}).strict()
type Fields = z.infer<typeof fields>
function valid(data: Fields) {
  const { source_id: source, destination_id: destination, category_id: category } = data
  if (source && destination) return source !== destination && category === null
  return Boolean((source ?? destination) && category)
}
const values = (data: Fields) => [data.memo,data.amount_minor,data.source_id,data.destination_id,data.category_id,
  data.department_id,data.payment_reference,data.accounting_date]
const columns = 'memo,amount_minor,source_id,destination_id,category_id,department_id,payment_reference,accounting_date'
const insert = (c: ApiContext, record: string, data: Fields) => db(c,
  `INSERT INTO v4_finance_transactions(workspace_id,id,${columns})
    SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_finance_transactions WHERE workspace_id=?)<300`,
  workspace(c),record,...values(data),workspace(c))

async function change(c: ApiContext, statement: D1PreparedStatement, action: string, record: string, created = false, resource = 'finance-transactions') {
  try {
    const [result] = await c.env.DB.batch([statement,audit(c,action,resource,record)])
    if (!result.meta.changes) return error(c, created ? 429 : 409, created ? 'quota_exceeded' : 'stale_record')
    return ok(c, { id: record }, created ? 201 : 200)
  } catch (e) {
    if (e instanceof Error && e.message.includes('constraint failed')) return error(c, 409, 'constraint_conflict')
    throw e
  }
}

finance.get('/transactions', async c => {
  const params = z.object({
    q: z.string().max(100).default(''),
    state: z.enum(['draft','submitted','approved','posted','']).default(''),
    page: z.coerce.number().int().min(1).max(30).default(1),
    sort: z.enum(['asc','desc']).default('desc'),
  }).safeParse(c.req.query())
  if (!params.success) return error(c,400,'invalid_input')
  const { q,state,page,sort } = params.data
  const where = "WHERE workspace_id=? AND instr(lower(memo),lower(?))>0 AND (?='' OR state=?)"
  const args = [workspace(c),q,state,state]
  const [rows,count] = await c.env.DB.batch([
    db(c,`SELECT id,${columns},state,version,reverses_id FROM v4_finance_transactions ${where}
           ORDER BY accounting_date ${sort},id LIMIT 20 OFFSET ?`,...args,(page-1)*20),
    db(c,`SELECT COUNT(*) total FROM v4_finance_transactions ${where}`,...args),
  ])
  return c.json({ data:rows.results, pagination:{ page,pageSize:20,total:(count.results[0] as { total: number }).total }, requestId:c.get('requestId') })
})
finance.get('/transactions/:id', async c => {
  const record = await db(c,`SELECT id,${columns},state,version,reverses_id FROM v4_finance_transactions
    WHERE workspace_id=? AND id=?`,workspace(c),c.req.param('id')).first()
  return record ? ok(c,record) : error(c,404,'not_found')
})
finance.post('/transactions', permit('admin','manager','staff'), async c => {
  const parsed = await input(c,fields)
  if (parsed.response) return parsed.response
  if (!valid(parsed.data)) return error(c,400,'invalid_input')
  const record = crypto.randomUUID()
  return change(c,insert(c,record,parsed.data),'create',record,true)
})
finance.put('/transactions/:id', permit('admin','manager','staff'), async c => {
  const parsed = await input(c,fields.extend({ version }))
  if (parsed.response) return parsed.response
  if (!valid(parsed.data)) return error(c,400,'invalid_input')
  const record = c.req.param('id')
  return change(c,db(c,`UPDATE v4_finance_transactions SET ${columns.split(',').map(key => key+'=?').join(',')},
    version=version+1 WHERE workspace_id=? AND id=? AND state='draft' AND version=?`,
    ...values(parsed.data),workspace(c),record,parsed.data.version),'update',record)
})
finance.delete('/transactions/:id', permit('admin','manager','staff'), async c => {
  const parsed = version.safeParse(Number(c.req.query('version')))
  if (!parsed.success) return error(c,400,'invalid_input')
  const record = c.req.param('id')
  return change(c,db(c,`DELETE FROM v4_finance_transactions WHERE workspace_id=? AND id=? AND state='draft' AND version=?`,
    workspace(c),record,parsed.data),'delete',record)
})

const transitions = [
  { action:'submit', previous:'draft', next:'submitted', policy:permit('admin','manager','staff') },
  { action:'approve', previous:'submitted', next:'approved', policy:permit('admin','manager') },
  { action:'post', previous:'approved', next:'posted', policy:permit('admin','manager') },
]
for (const { action,previous,next,policy } of transitions) {
  finance.post('/transactions/:id/' + action,policy,async c => {
    const parsed = await input(c,z.object({ version }).strict())
    if (parsed.response) return parsed.response
    const record = c.req.param('id')!
    return change(c,db(c,`UPDATE v4_finance_transactions SET state=?,version=version+1,
      posted_at=CASE WHEN ?='posted' THEN unixepoch() ELSE NULL END
      WHERE workspace_id=? AND id=? AND state=? AND version=?`,
      next,next,workspace(c),record,previous,parsed.data.version),action,record)
  })
}
finance.post('/transactions/:id/reverse',permit('admin','manager'),async c => {
  const record = crypto.randomUUID()
  const original = c.req.param('id')
  return change(c,db(c,`INSERT INTO v4_finance_transactions(workspace_id,id,${columns},state,posted_at,reverses_id)
    SELECT workspace_id,?,memo,amount_minor,destination_id,source_id,category_id,department_id,NULL,date('now'),
      'posted',unixepoch(),id FROM v4_finance_transactions
    WHERE workspace_id=? AND id=? AND state='posted' AND reverses_id IS NULL
      AND NOT EXISTS(SELECT 1 FROM v4_finance_transactions reversal WHERE reversal.workspace_id=? AND reversal.reverses_id=?)
      AND (SELECT COUNT(*) FROM v4_finance_transactions WHERE workspace_id=?)<400`,
    record,workspace(c),original,workspace(c),original,workspace(c)),'reverse',record)
})

finance.get('/report', async c => {
  const ws = workspace(c)
  const [accounts,months,budgets] = await c.env.DB.batch([
    db(c,`SELECT a.id,a.name,COALESCE(SUM(CASE WHEN t.destination_id=a.id THEN amount_minor ELSE -amount_minor END),0) balance_minor
      FROM v4_finance_accounts a LEFT JOIN v4_finance_transactions t ON t.workspace_id=a.workspace_id
      AND t.state='posted' AND (t.source_id=a.id OR t.destination_id=a.id)
      WHERE a.workspace_id=? GROUP BY a.id,a.name ORDER BY a.name`,ws),
    db(c,`SELECT substr(accounting_date,1,7) period,
      SUM(CASE WHEN source_id IS NULL AND reverses_id IS NULL THEN amount_minor
        WHEN destination_id IS NULL AND reverses_id IS NOT NULL THEN -amount_minor ELSE 0 END) income_minor,
      SUM(CASE WHEN destination_id IS NULL AND reverses_id IS NULL THEN amount_minor
        WHEN source_id IS NULL AND reverses_id IS NOT NULL THEN -amount_minor ELSE 0 END) expense_minor
      FROM v4_finance_transactions WHERE workspace_id=? AND state='posted' GROUP BY period ORDER BY period`,ws),
    db(c,`SELECT b.*,COALESCE(SUM(CASE WHEN t.destination_id IS NULL AND t.reverses_id IS NULL THEN t.amount_minor
      WHEN t.source_id IS NULL AND t.reverses_id IS NOT NULL THEN -t.amount_minor ELSE 0 END),0) spent_minor
      FROM v4_finance_budgets b LEFT JOIN v4_finance_transactions t ON t.workspace_id=b.workspace_id
      AND t.category_id=b.category_id AND t.department_id=b.department_id AND t.state='posted'
      AND substr(t.accounting_date,1,7)=b.period WHERE b.workspace_id=? GROUP BY b.id ORDER BY b.period DESC`,ws),
  ])
  return ok(c,{ accounts:accounts.results,months:months.results,budgets:budgets.results })
})

const budget = z.object({ category_id:id, department_id:id, period:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), limit_minor:amount }).strict()
finance.post('/budgets',permit('admin','manager'),async c => {
  const parsed = await input(c,budget)
  if (parsed.response) return parsed.response
  const record = crypto.randomUUID()
  const { category_id,department_id,period,limit_minor } = parsed.data
  return change(c,db(c,`INSERT INTO v4_finance_budgets(workspace_id,id,category_id,department_id,period,limit_minor)
    SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_finance_budgets WHERE workspace_id=?)<100`,
    workspace(c),record,category_id,department_id,period,limit_minor,workspace(c)),'create',record,true,'finance-budgets')
})
finance.put('/budgets/:id',permit('admin','manager'),async c => {
  const parsed = await input(c,budget.extend({ version }))
  if (parsed.response) return parsed.response
  const record = c.req.param('id')
  const { category_id,department_id,period,limit_minor,version:current } = parsed.data
  return change(c,db(c,`UPDATE v4_finance_budgets SET category_id=?,department_id=?,period=?,limit_minor=?,version=version+1
    WHERE workspace_id=? AND id=? AND version=?`,category_id,department_id,period,limit_minor,workspace(c),record,current),
    'update',record,false,'finance-budgets')
})
finance.delete('/budgets/:id',permit('admin','manager'),async c => {
  const parsed = version.safeParse(Number(c.req.query('version')))
  if (!parsed.success) return error(c,400,'invalid_input')
  const record = c.req.param('id')
  return change(c,db(c,'DELETE FROM v4_finance_budgets WHERE workspace_id=? AND id=? AND version=?',workspace(c),record,parsed.data),
    'delete',record,false,'finance-budgets')
})

finance.get('/csv', async c => {
  const result = await db(c,`SELECT ${columns} FROM v4_finance_transactions
    WHERE workspace_id=? ORDER BY accounting_date DESC,id`,workspace(c)).all<Record<string,string|number|null>>()
  const keys = columns.split(',')
  const rows = result.results.map(row=>keys.map(key=>csvCell(row[key])).join(','))
  return c.text([keys.join(','),...rows].join('\r\n'),200,{
    'Content-Type':'text/csv; charset=utf-8',
    'Content-Disposition':'attachment; filename="transactions.csv"',
  })
})
finance.post('/csv', permit('admin','manager','staff'), async c => {
  const parsed = await input(c,z.object({ csv:z.string().min(1).max(24000) }).strict())
  if (parsed.response) return parsed.response
  let rows: string[][]
  try { rows = parseCsv(parsed.data.csv) }
  catch { return error(c,400,'invalid_csv') }
  const [header,...body] = rows
  if (!header || header.join(',') !== columns || !body.length || body.length>9) return error(c,400,'invalid_csv')
  const records = []
  for (const [index,row] of body.entries()) {
    const [memo,money,source,destination,category,department,payment,day] = row
    const validation = fields.safeParse({ memo,amount_minor:Number(money),source_id:source||null,destination_id:destination||null,
      category_id:category||null,department_id:department||null,payment_reference:payment||null,accounting_date:day })
    if (row.length !== 8 || !/^\d+$/.test(money) || !validation.success || !valid(validation.data)) {
      return error(c,400,'invalid_csv',{ row:index+2 })
    }
    records.push({ id:crypto.randomUUID(),data:validation.data })
  }
  const tuples = records.map(()=>'(?,?,?,?,?,?,?,?,?,?)').join(',')
  try {
    const [result] = await c.env.DB.batch([
      db(c,`WITH incoming(workspace_id,id,${columns}) AS (VALUES ${tuples})
        INSERT INTO v4_finance_transactions(workspace_id,id,${columns}) SELECT * FROM incoming
        WHERE (SELECT COUNT(*) FROM v4_finance_transactions WHERE workspace_id=?)<=?`,
        ...records.flatMap(record=>[workspace(c),record.id,...values(record.data)]),workspace(c),300-records.length),
      audit(c,'import','finance-transactions',records[0].id),
    ])
    if (!result.meta.changes) return error(c,429,'quota_exceeded')
    return ok(c,{ imported:result.meta.changes },201)
  } catch (e) {
    if (e instanceof Error && e.message.includes('constraint failed')) return error(c,409,'constraint_conflict')
    throw e
  }
})

finance.get('/transactions/:id/payments',async c => {
  const found = await db(c,'SELECT id FROM v4_finance_transactions WHERE workspace_id=? AND id=?',
    workspace(c),c.req.param('id')).first()
  if (!found) return error(c,404,'not_found')
  const rows = await db(c,`SELECT id,amount_minor,reference,paid_on FROM v4_finance_payments
    WHERE workspace_id=? AND transaction_id=? ORDER BY paid_on,id`,workspace(c),c.req.param('id')).all()
  return ok(c,rows.results)
})
finance.post('/transactions/:id/payments',permit('admin','manager'),async c => {
  const parsed = await input(c,z.object({amount_minor:amount,reference:z.string().trim().min(1).max(80),paid_on:date}).strict())
  if (parsed.response) return parsed.response
  const { amount_minor,reference,paid_on } = parsed.data
  const record = crypto.randomUUID()
  const transaction = c.req.param('id')
  return change(c,db(c,`INSERT INTO v4_finance_payments(workspace_id,id,transaction_id,amount_minor,reference,paid_on)
    SELECT t.workspace_id,?,t.id,?,?,? FROM v4_finance_transactions t
    WHERE t.workspace_id=? AND t.id=? AND t.state='posted' AND t.reverses_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM v4_finance_transactions r WHERE r.workspace_id=t.workspace_id AND r.reverses_id=t.id)
    AND t.amount_minor >= ? + (SELECT COALESCE(SUM(p.amount_minor),0) FROM v4_finance_payments p
      WHERE p.workspace_id=t.workspace_id AND p.transaction_id=t.id)
    AND (SELECT COUNT(*) FROM v4_finance_payments p WHERE p.workspace_id=t.workspace_id AND p.transaction_id=t.id)<20`,
    record,amount_minor,reference,paid_on,workspace(c),transaction,amount_minor),'create',record,false,'finance-payments')
})
