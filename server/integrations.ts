import { Hono } from 'hono'
import { z } from 'zod'
import { audit,error,input,ok,permit } from './session'
import type { ApiContext,Env } from './session'

const endpoints = {
  health: { method:'GET',path:'/health' },
  inventory: { method:'GET',path:'/inventory' },
  webhook: { method:'POST',path:'/webhook' },
} as const
const target=z.enum(['health','inventory','webhook'])
type Target=z.infer<typeof target>
const webhook=z.object({
  event:z.enum(['purchase.approved','ticket.resolved','stock.received']),
  scenario:z.enum(['success','temporary_failure','permanent_failure']),
}).strict()
type Payload = z.infer<typeof webhook> | Record<string,never>

const internal = new Hono<Env & { Bindings: { workspaceId:string; attempt:number } }>()
internal.get('/health',c=>c.json({status:'ok'}))
internal.get('/inventory',async c=>{
  const count=await c.env.DB.prepare('SELECT COUNT(*) total FROM v4_inventory_products WHERE workspace_id=?')
    .bind(c.env.workspaceId).first<{total:number}>()
  return c.json({products:count?.total??0})
})
internal.post('/webhook',async c=>{
  const {event,scenario}=webhook.parse(await c.req.json())
  const retryable=scenario==='temporary_failure'&&c.env.attempt===1
  if (retryable) return c.json({event,status:'unavailable',retryable:true},503)
  if (scenario==='permanent_failure') return c.json({event,status:'rejected',retryable:false},422)
  return c.json({event,status:'accepted'},202)
})

export const integrations=new Hono<Env>().basePath('/integrations')
const ws=(c:ApiContext)=>c.get('session').id
const db=(c:ApiContext,query:string,...args:unknown[])=>c.env.DB.prepare(query).bind(...args)
const creators=permit('admin','manager','staff')
const managers=permit('admin','manager')
const id=z.string().min(1).max(64)
const version=z.number().int().positive()
const definition=z.object({name:z.string().trim().min(1).max(100),target,enabled:z.boolean()}).strict()
type Endpoint = {id:string;name:string;target:Target;enabled:number;version:number}
const fields='id,name,target,enabled,version'

async function update(c:ApiContext,statement:D1PreparedStatement,action:string,id:string,created=false) {
  try {
    const [res]=await c.env.DB.batch([statement,audit(c,action,'integration-endpoints',id)])
    return res.meta.changes?ok(c,{id},created?201:200):error(c,409,'integration_conflict')
  } catch(e) {
    if(e instanceof Error&&e.message.includes('constraint failed'))return error(c,409,'constraint_conflict')
    throw e
  }
}
integrations.get('/targets',c=>ok(c,Object.entries(endpoints).map(([id,route])=>({id,...route}))))
integrations.get('/endpoints',async c=>{
  const parsed=z.string().max(100).safeParse(c.req.query('q')??'')
  if(!parsed.success)return error(c,400,'invalid_input')
  return ok(c,(await db(c,`SELECT ${fields} FROM v4_integration_endpoints WHERE workspace_id=? AND archived_at IS NULL
    AND instr(lower(name),lower(?))>0 ORDER BY name LIMIT 50`,ws(c),parsed.data).all()).results)
})
integrations.get('/endpoints/:id',async c=>{
  const row=await db(c,`SELECT ${fields} FROM v4_integration_endpoints WHERE workspace_id=? AND id=? AND archived_at IS NULL`,ws(c),c.req.param('id')).first()
  return row?ok(c,row):error(c,404,'not_found')
})
integrations.post('/endpoints',managers,async c=>{
  const parsed=await input(c,definition)
  if(parsed.response)return parsed.response
  const record=crypto.randomUUID()
  const {name,target,enabled}=parsed.data
  return update(c,db(c,`INSERT INTO v4_integration_endpoints(workspace_id,id,name,target,enabled)
    SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_integration_endpoints WHERE workspace_id=?)<50`,
    ws(c),record,name,target,Number(enabled),ws(c)),'create',record,true)
})
integrations.put('/endpoints/:id',managers,async c=>{
  const parsed=await input(c,definition.extend({version}))
  if(parsed.response)return parsed.response
  const {name,target,enabled,version:current}=parsed.data
  const record=c.req.param('id')
  return update(c,db(c,`UPDATE v4_integration_endpoints SET name=?,target=?,enabled=?,version=version+1
    WHERE workspace_id=? AND id=? AND version=? AND archived_at IS NULL`,name,target,Number(enabled),ws(c),record,current),'update',record)
})
integrations.delete('/endpoints/:id',managers,async c=>{
  const parsed=version.safeParse(Number(c.req.query('version')))
  if(!parsed.success)return error(c,400,'invalid_input')
  const record=c.req.param('id')
  return update(c,db(c,`UPDATE v4_integration_endpoints SET archived_at=unixepoch(),enabled=0,version=version+1
    WHERE workspace_id=? AND id=? AND version=? AND archived_at IS NULL`,ws(c),record,parsed.data),'delete',record)
})
const historyFields='id,endpoint_id,target,correlation_id,parent_id,attempt,status,latency_ms,created_at'
integrations.get('/runs',async c=>{
  const parsed=z.object({page:z.coerce.number().int().min(1).max(30).default(1),outcome:z.enum(['','success','failure']).default(''),
    correlation:z.string().max(36).default('')}).safeParse(c.req.query())
  if(!parsed.success)return error(c,400,'invalid_input')
  const {page,outcome,correlation}=parsed.data
  const where=`WHERE workspace_id=? AND (?='' OR correlation_id=?) AND (?='' OR (status<400 AND ?='success') OR (status>=400 AND ?='failure'))`
  const args=[ws(c),correlation,correlation,outcome,outcome,outcome]
  const [records,count]=await c.env.DB.batch([
    db(c,`SELECT ${historyFields} FROM v4_integration_runs ${where} ORDER BY created_at DESC,id LIMIT 20 OFFSET ?`,...args,(page-1)*20),
    db(c,`SELECT COUNT(*) total FROM v4_integration_runs ${where}`,...args),
  ])
  return c.json({data:records.results,pagination:{page,pageSize:20,total:(count.results[0] as {total:number}).total},requestId:c.get('requestId')})
})
integrations.get('/runs/:id',async c=>{
  const row=await db(c,`SELECT ${historyFields},request_json,response_json FROM v4_integration_runs WHERE workspace_id=? AND id=?`,ws(c),c.req.param('id')).first()
  return row?ok(c,row):error(c,404,'not_found')
})
const empty=z.object({}).strict()
integrations.post('/playground',creators,async c=>{
  const parsed=await input(c,z.object({endpoint_id:id,payload:z.unknown().optional()}).strict())
  if(parsed.response)return parsed.response
  const record=await db(c,`SELECT ${fields} FROM v4_integration_endpoints
    WHERE workspace_id=? AND id=? AND enabled=1 AND archived_at IS NULL`,ws(c),parsed.data.endpoint_id).first<Endpoint>()
  if(!record)return error(c,404,'not_found')
  const validation=(record.target==='webhook'?webhook:empty).safeParse(parsed.data.payload??{})
  if(!validation.success)return error(c,400,'invalid_input')
  return run(c,record,validation.data,crypto.randomUUID(),1,null)
})
integrations.post('/runs/:id/retry',managers,async c=>{
  const row=await db(c,`SELECT l.id,l.correlation_id,l.attempt,l.request_json,e.id endpoint_id,e.name,e.target,e.enabled,e.version
    FROM v4_integration_runs l JOIN v4_integration_endpoints e ON e.workspace_id=l.workspace_id AND e.id=l.endpoint_id
    WHERE l.workspace_id=? AND l.id=? AND l.status BETWEEN 500 AND 599 AND l.attempt<3
    AND e.target=l.target AND e.enabled=1 AND e.archived_at IS NULL`,ws(c),c.req.param('id'))
    .first<Endpoint & {id:string;correlation_id:string;attempt:number;request_json:string;endpoint_id:string}>()
  if(!row)return error(c,409,'integration_conflict')
  const validation=(row.target==='webhook'?webhook:empty).safeParse(JSON.parse(row.request_json))
  if(!validation.success)return error(c,409,'integration_conflict')
  return run(c,{...row,id:row.endpoint_id},validation.data,row.correlation_id,row.attempt+1,row.id)
})
async function run(c:ApiContext,endpoint:Endpoint,payload:Payload,correlation:string,attempt:number,parent:string|null) {
  const record=crypto.randomUUID()
  const trace=endpoints[endpoint.target]
  const started=performance.now()
  const response=await internal.request(trace.path,{
    method:trace.method,
    headers:{'Content-Type':'application/json','X-Correlation-Id':correlation},
    ...(trace.method==='POST'?{body:JSON.stringify(payload)}:{}),
  },{...c.env,workspaceId:ws(c),attempt})
  const latency=Math.max(0,Math.round(performance.now()-started))
  const data=await response.json()
  try {
    const [result]=await c.env.DB.batch([
      db(c,`INSERT INTO v4_integration_runs(workspace_id,id,endpoint_id,target,correlation_id,parent_id,attempt,status,latency_ms,request_json,response_json)
        SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_integration_runs WHERE workspace_id=?)<300
        AND EXISTS(SELECT 1 FROM v4_integration_endpoints WHERE workspace_id=? AND id=? AND version=? AND enabled=1 AND archived_at IS NULL)`,
        ws(c),record,endpoint.id,endpoint.target,correlation,parent,attempt,response.status,latency,JSON.stringify(payload),JSON.stringify(data),
        ws(c),ws(c),endpoint.id,endpoint.version),
      audit(c,parent?'retry':'run','integration-runs',record),
    ])
    if(!result.meta.changes)return error(c,409,'integration_conflict')
    c.header('X-Correlation-Id',correlation)
    return ok(c,{id:record,status:response.status,latency_ms:latency,correlation_id:correlation,attempt,response:data},201)
  } catch(e) {
    if(e instanceof Error&&e.message.includes('constraint failed'))return error(c,409,'integration_conflict')
    throw e
  }
}
integrations.get('/report',async c=>ok(c,(await db(c,`SELECT target,COUNT(*) total,
  SUM(status BETWEEN 200 AND 399) successes,AVG(latency_ms) average_ms,MAX(latency_ms) maximum_ms
  FROM v4_integration_runs WHERE workspace_id=? GROUP BY target ORDER BY target`,ws(c)).all()).results))
