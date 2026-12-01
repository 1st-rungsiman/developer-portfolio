import { Hono } from 'hono'
import { z } from 'zod'
import { audit,error,input,ok,permit } from './session'
import type { ApiContext,Env } from './session'

export const approvals=new Hono<Env>().basePath('/approvals')
const requestors=permit('admin','manager','staff')
const managers=permit('admin','manager')
const id=z.string().min(1).max(64)
const currentVersion=z.number().int().positive()
const role=z.enum(['admin','manager','staff'])
const maxMoney=100_000_000_000
const ws=(c:ApiContext)=>c.get('session').id
const actor=(c:ApiContext)=>c.get('session').role
const sql=(c:ApiContext,query:string,...values:unknown[])=>c.env.DB.prepare(query).bind(...values)

async function save(c:ApiContext,steps:D1PreparedStatement[],record:string,create=false) {
  try {
    const [mutation]=await c.env.DB.batch(steps)
    return mutation.meta.changes?ok(c,{id:record},create?201:200):error(c,409,'workflow_conflict')
  } catch(e) {
    if(e instanceof Error&&e.message.includes('constraint failed'))return error(c,409,'constraint_conflict')
    throw e
  }
}
function event(c:ApiContext,record:string,action:string,note:string,revision:number|null=null) {
  return sql(c,`INSERT INTO v4_approval_events(workspace_id,request_id,revision,actor,action,note)
    SELECT workspace_id,id,COALESCE(?,revision),?,?,? FROM v4_approval_requests WHERE workspace_id=? AND id=? AND changes()>0`,
    revision,actor(c),action,note,ws(c),record)
}

const rule=z.object({
  minimum_minor:z.number().int().min(0).max(maxMoney),position:z.number().int().min(1).max(3),
  role,sla_hours:z.number().int().min(1).max(720),
}).strict()
const definition=z.object({name:z.string().trim().min(1).max(100),rules:z.array(rule).min(1).max(15)}).strict()
function validRules(rules:z.infer<typeof rule>[]) {
  return rules.some(item=>item.minimum_minor===0) && new Set(rules.map(item=>item.minimum_minor+':'+item.role)).size===rules.length
}
function rulesStatement(c:ApiContext,record:string,version:number,rules:z.infer<typeof rule>[]) {
  // Use a JSON value so the rule limit remains below D1's bound-parameter cap.
  return sql(c,`INSERT INTO v4_approval_rules(workspace_id,type_id,workflow_version,minimum_minor,position,role,sla_hours)
    SELECT ?,?,?,json_extract(value,'$.minimum_minor'),json_extract(value,'$.position'),
      json_extract(value,'$.role'),json_extract(value,'$.sla_hours')
    FROM json_each(?) WHERE changes()>0`,ws(c),record,version,JSON.stringify(rules))
}
approvals.get('/types',async c=>ok(c,(await sql(c,`SELECT id,name,version FROM v4_approval_types
  WHERE workspace_id=? ORDER BY name`,ws(c)).all()).results))
approvals.get('/types/:id',async c=>{
  const record=c.req.param('id')
  const type=await sql(c,'SELECT id,name,version FROM v4_approval_types WHERE workspace_id=? AND id=?',ws(c),record)
    .first<{id:string;name:string;version:number}>()
  if(!type)return error(c,404,'not_found')
  const rules=await sql(c,`SELECT minimum_minor,position,role,sla_hours FROM v4_approval_rules
    WHERE workspace_id=? AND type_id=? AND workflow_version=? ORDER BY minimum_minor,position,role`,ws(c),record,type.version).all()
  return ok(c,{...type,rules:rules.results})
})
approvals.post('/types',permit('admin'),async c=>{
  const parsed=await input(c,definition)
  if(parsed.response)return parsed.response
  const {name,rules}=parsed.data
  if(!validRules(rules))return error(c,400,'invalid_input')
  const record=crypto.randomUUID()
  return save(c,[sql(c,`INSERT INTO v4_approval_types(workspace_id,id,name)
    SELECT ?,?,? WHERE (SELECT COUNT(*) FROM v4_approval_types WHERE workspace_id=?)<30`,ws(c),record,name,ws(c)),
  rulesStatement(c,record,1,rules),audit(c,'create','approval-types',record)],record,true)
})
approvals.put('/types/:id',permit('admin'),async c=>{
  const parsed=await input(c,definition.extend({version:currentVersion}))
  if(parsed.response)return parsed.response
  const {name,version,rules}=parsed.data
  if(!validRules(rules))return error(c,400,'invalid_input')
  const record=c.req.param('id')
  if(version>=30)return error(c,429,'quota_exceeded')
  return save(c,[sql(c,'UPDATE v4_approval_types SET name=?,version=version+1 WHERE workspace_id=? AND id=? AND version=?',
    name,ws(c),record,version),rulesStatement(c,record,version+1,rules),audit(c,'update','approval-types',record)],record)
})

const request=z.object({
  title:z.string().trim().min(1).max(150),description:z.string().trim().min(1).max(1000),
  type_id:id,amount_minor:z.number().int().min(0).max(maxMoney),
}).strict()
const requestFields='r.id,r.type_id,r.title,r.description,r.amount_minor,r.requester,r.state,r.version,r.revision,r.workflow_version,r.submitted_at,r.closed_at'
const activeTask=`t.revision=r.revision AND t.decided_at IS NULL AND t.activated_at IS NOT NULL
  AND (t.role=? OR EXISTS (SELECT 1 FROM v4_approval_delegations d
    WHERE d.workspace_id=t.workspace_id AND d.role=t.role AND d.delegate=? AND d.expires_at>unixepoch()))`
approvals.get('/requests',async c=>{
  const filters=z.object({view:z.enum(['all','mine','inbox']).default('all'),q:z.string().max(100).default(''),
    page:z.coerce.number().int().min(1).max(10).default(1)}).safeParse(c.req.query())
  if(!filters.success)return error(c,400,'invalid_input')
  const {view,q,page}=filters.data
  const filter=view==='mine'?'AND r.requester=?':view==='inbox'?`AND r.state='submitted' AND r.requester<>?
    AND EXISTS(SELECT 1 FROM v4_approval_tasks t WHERE t.workspace_id=r.workspace_id AND t.request_id=r.id AND ${activeTask})
    AND NOT EXISTS(SELECT 1 FROM v4_approval_tasks t WHERE t.workspace_id=r.workspace_id AND t.request_id=r.id
      AND t.revision=r.revision AND t.decided_by=?)`:''
  const bindings=view==='mine'?[actor(c)]:view==='inbox'?Array(4).fill(actor(c)):[]
  const where=`WHERE r.workspace_id=? AND instr(lower(r.title),lower(?))>0 ${filter}`
  const [rows,count]=await c.env.DB.batch([
    sql(c,`SELECT ${requestFields} FROM v4_approval_requests r ${where} ORDER BY r.submitted_at DESC,r.id LIMIT 20 OFFSET ?`,
      ws(c),q,...bindings,(page-1)*20),
    sql(c,`SELECT count(*) total FROM v4_approval_requests r ${where}`,ws(c),q,...bindings),
  ])
  return c.json({data:rows.results,pagination:{page,pageSize:20,total:(count.results[0] as {total:number}).total},requestId:c.get('requestId')})
})
approvals.get('/requests/:id',async c=>{
  const record=c.req.param('id')
  const [row,tasks,timeline]=await c.env.DB.batch([
    sql(c,`SELECT ${requestFields} FROM v4_approval_requests r WHERE workspace_id=? AND id=?`,ws(c),record),
    sql(c,`SELECT t.revision,t.role,t.position,t.sla_hours,t.activated_at,t.decided_by,t.decided_at,
      CASE WHEN r.state='submitted' AND r.requester<>? AND ${activeTask}
        AND NOT EXISTS(SELECT 1 FROM v4_approval_tasks done WHERE done.workspace_id=t.workspace_id
          AND done.request_id=t.request_id AND done.revision=t.revision AND done.decided_by=?)
      THEN 1 ELSE 0 END available
      FROM v4_approval_tasks t JOIN v4_approval_requests r ON r.workspace_id=t.workspace_id AND r.id=t.request_id
      WHERE t.workspace_id=? AND t.request_id=? ORDER BY t.revision,t.position,t.role`,actor(c),actor(c),actor(c),actor(c),ws(c),record),
    sql(c,`SELECT sequence,revision,actor,action,note,occurred_at FROM v4_approval_events
      WHERE workspace_id=? AND request_id=? ORDER BY sequence DESC LIMIT 100`,ws(c),record),
  ])
  return row.results.length ? ok(c,{...row.results[0] as object,tasks:tasks.results,timeline:timeline.results}) : error(c,404,'not_found')
})
approvals.post('/requests',requestors,async c=>{
  const parsed=await input(c,request)
  if(parsed.response)return parsed.response
  const record=crypto.randomUUID()
  const {title,description,type_id,amount_minor}=parsed.data
  return save(c,[sql(c,`INSERT INTO v4_approval_requests(workspace_id,id,type_id,title,description,amount_minor,requester)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_approval_requests WHERE workspace_id=?)<100`,
    ws(c),record,type_id,title,description,amount_minor,actor(c),ws(c)),event(c,record,'create',''),audit(c,'create','approval-requests',record)],record,true)
})
approvals.put('/requests/:id',requestors,async c=>{
  const parsed=await input(c,request.extend({version:currentVersion}))
  if(parsed.response)return parsed.response
  const {title,description,type_id,amount_minor,version}=parsed.data
  const record=c.req.param('id')
  return save(c,[sql(c,`UPDATE v4_approval_requests SET title=?,description=?,type_id=?,amount_minor=?,version=version+1
    WHERE workspace_id=? AND id=? AND requester=? AND version=? AND state IN ('draft','returned')`,
    title,description,type_id,amount_minor,ws(c),record,actor(c),version),event(c,record,'update',''),audit(c,'update','approval-requests',record)],record)
})
const actionInput=z.object({version:currentVersion,note:z.string().trim().max(1000).default('')}).strict()
const minRule=`SELECT MAX(b.minimum_minor) FROM v4_approval_rules b WHERE b.workspace_id=r.workspace_id
  AND b.type_id=r.type_id AND b.workflow_version=w.version AND b.minimum_minor<=r.amount_minor`
approvals.post('/requests/:id/submit',requestors,async c=>{
  const parsed=await input(c,actionInput)
  if(parsed.response)return parsed.response
  const record=c.req.param('id')
  return save(c,[sql(c,`UPDATE v4_approval_requests AS r SET state='submitted',version=version+1,revision=revision+1,
    submitted_at=unixepoch(),closed_at=NULL,workflow_version=(SELECT version FROM v4_approval_types w WHERE w.workspace_id=r.workspace_id AND w.id=r.type_id)
    WHERE workspace_id=? AND id=? AND requester=? AND version=? AND revision<20 AND state IN ('draft','returned')
    AND EXISTS(SELECT 1 FROM v4_approval_rules q JOIN v4_approval_types w ON w.workspace_id=q.workspace_id AND w.id=q.type_id
      WHERE q.workspace_id=r.workspace_id AND q.type_id=r.type_id AND q.workflow_version=w.version
        AND q.minimum_minor=(${minRule}) AND q.role<>r.requester)`,ws(c),record,actor(c),parsed.data.version),
  sql(c,`WITH eligible AS (
    SELECT r.workspace_id,r.id,r.revision,q.role,q.position,q.sla_hours
    FROM v4_approval_requests r JOIN v4_approval_types w ON w.workspace_id=r.workspace_id AND w.id=r.type_id
    JOIN v4_approval_rules q ON q.workspace_id=r.workspace_id AND q.type_id=r.type_id AND q.workflow_version=r.workflow_version
    WHERE r.workspace_id=? AND r.id=? AND q.minimum_minor=(${minRule}) AND q.role<>r.requester AND changes()>0
  ) INSERT INTO v4_approval_tasks(workspace_id,request_id,revision,role,position,sla_hours,activated_at)
    SELECT workspace_id,id,revision,role,position,sla_hours,CASE WHEN position=(SELECT MIN(position) FROM eligible) THEN unixepoch() END FROM eligible`,
    ws(c),record),event(c,record,'submit',parsed.data.note),audit(c,'submit','approval-requests',record)],record)
})

approvals.post('/requests/:id/cancel',requestors,async c=>{
  const parsed=await input(c,actionInput)
  if(parsed.response)return parsed.response
  const record=c.req.param('id')
  return save(c,[sql(c,`UPDATE v4_approval_requests SET state='cancelled',version=version+1,closed_at=unixepoch()
    WHERE workspace_id=? AND id=? AND requester=? AND version=? AND state IN ('draft','submitted','returned')`,
    ws(c),record,actor(c),parsed.data.version),event(c,record,'cancel',parsed.data.note),audit(c,'cancel','approval-requests',record)],record)
})

const decision=actionInput.extend({task_role:role})
for(const action of ['approve','reject','return'] as const){
  approvals.post('/requests/:id/'+action,requestors,async c=>{
    const parsed=await input(c,decision)
    if(parsed.response)return parsed.response
    const {version,note,task_role}=parsed.data
    if(action!=='approve'&&!note)return error(c,400,'invalid_input')
    const record=c.req.param('id')!
    const roleId=actor(c)
    const steps=[sql(c,`UPDATE v4_approval_tasks AS t SET decided_by=?,decided_at=unixepoch()
      WHERE t.workspace_id=? AND t.request_id=? AND t.role=? AND EXISTS(SELECT 1 FROM v4_approval_requests r
        WHERE r.workspace_id=t.workspace_id AND r.id=t.request_id AND r.version=? AND r.state='submitted'
        AND r.requester<>? AND ${activeTask})
      AND NOT EXISTS(SELECT 1 FROM v4_approval_tasks done WHERE done.workspace_id=t.workspace_id AND done.request_id=t.request_id
        AND done.revision=t.revision AND done.decided_by=?)`,roleId,ws(c),record,task_role,version,roleId,roleId,roleId,roleId)]
    steps.push(sql(c,`UPDATE v4_approval_requests AS r SET version=version+1,
      state=CASE WHEN ?='approve' THEN CASE WHEN EXISTS(SELECT 1 FROM v4_approval_tasks t WHERE t.workspace_id=r.workspace_id
        AND t.request_id=r.id AND t.revision=r.revision AND t.decided_at IS NULL) THEN 'submitted' ELSE 'approved' END
        WHEN ?='reject' THEN 'rejected' ELSE 'returned' END,
      closed_at=CASE WHEN ?='reject' OR (?='approve' AND NOT EXISTS(SELECT 1 FROM v4_approval_tasks t WHERE t.workspace_id=r.workspace_id
        AND t.request_id=r.id AND t.revision=r.revision AND t.decided_at IS NULL)) THEN unixepoch() ELSE NULL END
      WHERE workspace_id=? AND id=? AND version=? AND changes()>0`,action,action,action,action,ws(c),record,version))
    steps.push(event(c,record,action,note),audit(c,action,'approval-requests',record))
    if(action==='approve')steps.push(sql(c,`UPDATE v4_approval_tasks AS t SET activated_at=unixepoch()
      WHERE t.workspace_id=? AND t.request_id=? AND t.activated_at IS NULL AND EXISTS(SELECT 1 FROM v4_approval_requests r
        WHERE r.workspace_id=t.workspace_id AND r.id=t.request_id AND r.state='submitted' AND t.revision=r.revision AND r.version=?)
      AND NOT EXISTS(SELECT 1 FROM v4_approval_tasks prev WHERE prev.workspace_id=t.workspace_id AND prev.request_id=t.request_id
        AND prev.revision=t.revision AND prev.position<t.position AND prev.decided_at IS NULL)`,ws(c),record,version+1))
    return save(c,steps,record)
  })
}
approvals.get('/delegations',requestors,async c=>ok(c,(await sql(c,`SELECT role,delegate,expires_at FROM v4_approval_delegations
  WHERE workspace_id=? AND (role=? OR delegate=?) AND expires_at>unixepoch()`,ws(c),actor(c),actor(c)).all()).results))
approvals.put('/delegations',requestors,async c=>{
  const parsed=await input(c,z.object({delegate:role,hours:z.number().int().min(1).max(168)}).strict())
  if(parsed.response)return parsed.response
  if(parsed.data.delegate===actor(c))return error(c,400,'invalid_input')
  return save(c,[sql(c,`INSERT INTO v4_approval_delegations(workspace_id,role,delegate,expires_at) VALUES(?,?,?,unixepoch()+?*3600)
    ON CONFLICT(workspace_id,role) DO UPDATE SET delegate=excluded.delegate,expires_at=excluded.expires_at`,
    ws(c),actor(c),parsed.data.delegate,parsed.data.hours),audit(c,'update','approval-delegations',actor(c))],actor(c))
})
approvals.delete('/delegations',requestors,async c=>save(c,[sql(c,`DELETE FROM v4_approval_delegations WHERE workspace_id=? AND role=?`,
  ws(c),actor(c)),audit(c,'delete','approval-delegations',actor(c))],actor(c)))
approvals.get('/report',managers,async c=>ok(c,(await sql(c,`SELECT t.role,COUNT(*) total,
  SUM(CASE WHEN COALESCE(t.decided_at,unixepoch())>t.activated_at+t.sla_hours*3600 THEN 1 ELSE 0 END) overdue,
  AVG(CASE WHEN t.decided_at IS NOT NULL THEN t.decided_at-t.activated_at END) average_seconds
  FROM v4_approval_tasks t JOIN v4_approval_requests r ON r.workspace_id=t.workspace_id AND r.id=t.request_id
  WHERE t.workspace_id=? AND t.activated_at IS NOT NULL AND (t.decided_at IS NOT NULL OR (r.state='submitted' AND r.revision=t.revision))
  GROUP BY t.role ORDER BY t.role`,ws(c)).all()).results))
