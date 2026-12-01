import { Hono } from 'hono'
import { z } from 'zod'
import { audit,error,input,ok,permit } from './session'
import type { ApiContext,Env } from './session'

export const desk=new Hono<Env>().basePath('/desk')
const writable=permit('admin','manager','staff')
const manager=permit('admin','manager')
const ws=(c:ApiContext)=>c.get('session').id
const role=(c:ApiContext)=>c.get('session').role
const lead=(c:ApiContext)=>Number(['admin','manager'].includes(role(c)))
const db=(c:ApiContext,sql:string,...args:unknown[])=>c.env.DB.prepare(sql).bind(...args)
const title=z.string().trim().min(1).max(150)
const text=z.string().trim().min(1).max(4000)
const score=z.number().int().min(1).max(3)
const version=z.number().int().positive()
const ticketKind=z.enum(['incident','service_request','bug'])
const ticket=z.object({title,description:text,kind:ticketKind,impact:score,urgency:score}).strict()
const states=z.enum(['open','in_progress','resolved','closed'])
const ticketFields='id,title,description,kind,impact,urgency,priority,assignee_id,requester,state,root_cause,resolution,opened_at,due_at,resolved_at,reopen_count,version'
const priority=(impact:number,urgency:number)=>[4,4,4,4,3,2,1][impact+urgency]
export { priority }
async function save(c:ApiContext,statement:D1PreparedStatement,action:string,resource:string,record:string,created=false) {
  try {
    const [res]=await c.env.DB.batch([statement,audit(c,action,resource,record)])
    return res.meta.changes?ok(c,{id:record},created?201:200):error(c,409,'desk_conflict')
  } catch(e) {
    if(e instanceof Error&&e.message.includes('constraint failed'))return error(c,409,'constraint_conflict')
    throw e
  }
}
desk.get('/tickets',async c=>{
  const parsed=z.object({state:states.or(z.literal('')).default(''),kind:ticketKind.or(z.literal('')).default(''),
    q:z.string().max(100).default(''),page:z.coerce.number().int().min(1).max(10).default(1),
    sort:z.enum(['asc','desc']).default('asc'),pageSize:z.coerce.number().int().min(1).max(50).default(20)}).safeParse(c.req.query())
  if(!parsed.success)return error(c,400,'invalid_input')
  const {state,kind,q,page,sort,pageSize}=parsed.data
  const filter=`WHERE workspace_id=? AND deleted_at IS NULL AND (?='' OR state=?) AND (?='' OR kind=?)
    AND instr(lower(title),lower(?))>0`
  const args=[ws(c),state,state,kind,kind,q]
  const [rows,count]=await c.env.DB.batch([
    db(c,`SELECT ${ticketFields} FROM v4_desk_tickets ${filter} ORDER BY priority ${sort},opened_at DESC,id LIMIT ? OFFSET ?`,...args,pageSize,(page-1)*pageSize),
    db(c,`SELECT COUNT(*) total FROM v4_desk_tickets ${filter}`,...args),
  ])
  return c.json({data:rows.results,pagination:{page,pageSize,total:(count.results[0] as {total:number}).total},requestId:c.get('requestId')})
})
desk.get('/tickets/:id',async c=>{
  const row=await db(c,`SELECT ${ticketFields} FROM v4_desk_tickets WHERE workspace_id=? AND id=? AND deleted_at IS NULL`,
    ws(c),c.req.param('id')).first()
  if (!row) return error(c,404,'not_found')
  const history=await db(c,`SELECT sequence,state,resolution,root_cause,changed_at FROM v4_desk_history
    WHERE workspace_id=? AND ticket_id=? ORDER BY sequence DESC LIMIT 50`,ws(c),c.req.param('id')).all()
  return ok(c,{...row,history:history.results})
})
desk.post('/tickets',writable,async c=>{
  const parsed=await input(c,ticket)
  if(parsed.response)return parsed.response
  const {title,description,kind,impact,urgency}=parsed.data
  const record=crypto.randomUUID()
  return save(c,db(c,`INSERT INTO v4_desk_tickets(workspace_id,id,title,description,kind,impact,urgency,requester,due_at)
    SELECT ?,?,?,?,?,?,?,?,unixepoch()+s.resolution_hours*3600 FROM v4_desk_sla s WHERE s.workspace_id=? AND s.priority=?
    AND (SELECT COUNT(*) FROM v4_desk_tickets WHERE workspace_id=?)<100`,ws(c),record,title,description,kind,impact,urgency,role(c),ws(c),priority(impact,urgency),ws(c)),
    'create','desk-tickets',record,true)
})
desk.put('/tickets/:id',writable,async c=>{
  const parsed=await input(c,ticket.extend({version}))
  if(parsed.response)return parsed.response
  const {title,description,kind,impact,urgency,version:current}=parsed.data
  const record=c.req.param('id')
  return save(c,db(c,`UPDATE v4_desk_tickets SET title=?,description=?,kind=?,impact=?,urgency=?,version=version+1,
    due_at=CASE WHEN priority=? THEN due_at ELSE opened_at+(SELECT resolution_hours FROM v4_desk_sla WHERE workspace_id=? AND priority=?)*3600 END
    WHERE workspace_id=? AND id=? AND version=? AND deleted_at IS NULL AND state IN ('open','in_progress')
    AND (?=1 OR requester=? OR EXISTS(SELECT 1 FROM v4_members m WHERE m.workspace_id=? AND m.id=assignee_id AND m.role=?))`,
    title,description,kind,impact,urgency,priority(impact,urgency),ws(c),priority(impact,urgency),
    ws(c),record,current,lead(c),role(c),ws(c),role(c)),'update','desk-tickets',record)
})
desk.delete('/tickets/:id',manager,async c=>{
  const current=version.safeParse(Number(c.req.query('version')))
  if(!current.success)return error(c,400,'invalid_input')
  const record=c.req.param('id')
  return save(c,db(c,`UPDATE v4_desk_tickets SET deleted_at=unixepoch(),version=version+1
    WHERE workspace_id=? AND id=? AND version=? AND state IN ('open','closed') AND deleted_at IS NULL`,ws(c),record,current.data),
    'delete','desk-tickets',record)
})
desk.put('/tickets/:id/assignment',manager,async c=>{
  const parsed=await input(c,z.object({version,assignee_id:z.string().min(1).max(80).nullable()}).strict())
  if(parsed.response)return parsed.response
  const record=c.req.param('id')
  return save(c,db(c,`UPDATE v4_desk_tickets SET assignee_id=?,version=version+1 WHERE workspace_id=? AND id=? AND version=?
    AND deleted_at IS NULL AND state IN ('open','in_progress') AND (? IS NULL OR EXISTS(SELECT 1 FROM v4_members
    WHERE workspace_id=? AND id=? AND role<>'viewer'))`,parsed.data.assignee_id,ws(c),record,parsed.data.version,
    parsed.data.assignee_id,ws(c),parsed.data.assignee_id),'assign','desk-tickets',record)
})
const moves={
  start:{from:['open'],to:'in_progress'},
  resolve:{from:['in_progress'],to:'resolved'},
  close:{from:['resolved'],to:'closed'},
  reopen:{from:['resolved','closed'],to:'in_progress'},
} as const
for(const action of Object.keys(moves) as (keyof typeof moves)[]){
  desk.post('/tickets/:id/'+action,writable,async c=>{
    const parsed=await input(c,z.object({version,resolution:text.optional(),root_cause:text.optional()}).strict())
    if(parsed.response)return parsed.response
    const {resolution,root_cause,version:current}=parsed.data
    const {from,to}=moves[action]
    const record=c.req.param('id')!
    if(action==='resolve'&&!resolution)return error(c,400,'resolution_required')
    return save(c,db(c,`UPDATE v4_desk_tickets SET state=?,version=version+1,
      root_cause=CASE WHEN ?='resolve' THEN ? WHEN ?='reopen' THEN NULL ELSE root_cause END,
      resolution=CASE WHEN ?='resolve' THEN ? WHEN ?='reopen' THEN NULL ELSE resolution END,
      resolved_at=CASE WHEN ?='resolve' THEN unixepoch() WHEN ?='reopen' THEN NULL ELSE resolved_at END,
      opened_at=CASE WHEN ?='reopen' THEN unixepoch() ELSE opened_at END,
      due_at=CASE WHEN ?='reopen' THEN unixepoch()+(SELECT resolution_hours FROM v4_desk_sla s
        WHERE s.workspace_id=v4_desk_tickets.workspace_id AND s.priority=v4_desk_tickets.priority)*3600 ELSE due_at END,
      reopen_count=reopen_count+CASE WHEN ?='reopen' THEN 1 ELSE 0 END
      WHERE workspace_id=? AND id=? AND version=? AND state IN (${from.map(()=>'?').join(',')}) AND deleted_at IS NULL
      AND (?=1 OR requester=? OR EXISTS(SELECT 1 FROM v4_members m WHERE m.workspace_id=? AND m.id=assignee_id AND m.role=?))
      AND (?<>'resolve' OR kind='service_request' OR ? IS NOT NULL)`,
      to,action,root_cause??null,action,action,resolution??null,action,action,action,action,action,action,ws(c),record,current,...from,
      lead(c),role(c),ws(c),role(c),action,root_cause??null),action,'desk-tickets',record)
  })
}
desk.get('/tickets/:id/comments',async c=>{
  const record=c.req.param('id')
  const visible=await db(c,`SELECT id FROM v4_desk_tickets WHERE workspace_id=? AND id=? AND deleted_at IS NULL`,ws(c),record).first()
  if(!visible)return error(c,404,'not_found')
  const rows=await db(c,`SELECT c.id,c.author,c.body,c.private,c.created_at FROM v4_desk_comments c JOIN v4_desk_tickets t
    ON t.workspace_id=c.workspace_id AND t.id=c.ticket_id WHERE c.workspace_id=? AND c.ticket_id=?
    AND (private=0 OR ?=1 OR EXISTS(SELECT 1 FROM v4_members m WHERE m.workspace_id=t.workspace_id AND m.id=t.assignee_id AND m.role=?))
    ORDER BY c.created_at,c.id`,ws(c),record,lead(c),role(c)).all()
  return ok(c,rows.results)
})
desk.post('/tickets/:id/comments',writable,async c=>{
  const parsed=await input(c,z.object({body:text,private:z.boolean().default(false)}).strict())
  if(parsed.response)return parsed.response
  const record=crypto.randomUUID()
  const ticketId=c.req.param('id')
  return save(c,db(c,`INSERT INTO v4_desk_comments(workspace_id,ticket_id,id,author,body,private)
    SELECT t.workspace_id,t.id,?,?,?,? FROM v4_desk_tickets t WHERE t.workspace_id=? AND t.id=? AND t.deleted_at IS NULL
    AND (?=0 OR ?=1 OR EXISTS(SELECT 1 FROM v4_members m WHERE m.workspace_id=t.workspace_id AND m.id=t.assignee_id AND m.role=?))
    AND (SELECT COUNT(*) FROM v4_desk_comments c WHERE c.workspace_id=t.workspace_id AND c.ticket_id=t.id)<50`,
    record,role(c),parsed.data.body,+parsed.data.private,ws(c),ticketId,+parsed.data.private,lead(c),role(c)),
    'create','desk-comments',record,true)
})
desk.get('/policies',async c=>ok(c,(await db(c,'SELECT priority,resolution_hours,version FROM v4_desk_sla WHERE workspace_id=? ORDER BY priority',ws(c)).all()).results))
desk.put('/policies/:priority',permit('admin'),async c=>{
  const parsed=await input(c,z.object({resolution_hours:z.number().int().min(1).max(720),version}).strict())
  if(parsed.response)return parsed.response
  const record=c.req.param('priority')
  if(!/^[1-4]$/.test(record))return error(c,400,'invalid_input')
  return save(c,db(c,`UPDATE v4_desk_sla SET resolution_hours=?,version=version+1 WHERE workspace_id=? AND priority=? AND version=?`,
    parsed.data.resolution_hours,ws(c),Number(record),parsed.data.version),'update','desk-sla',record)
})
desk.get('/report',async c=>ok(c,(await db(c,`SELECT kind,state,count(*) total,
  SUM(CASE WHEN COALESCE(resolved_at,unixepoch())>due_at THEN 1 ELSE 0 END) overdue,
  AVG(CASE WHEN resolved_at IS NOT NULL THEN resolved_at-opened_at END) average_seconds,
  SUM(reopen_count) reopened FROM v4_desk_tickets WHERE workspace_id=? AND deleted_at IS NULL GROUP BY kind,state ORDER BY kind,state`,
  ws(c)).all()).results))

const article=z.object({title,body:text}).strict()
desk.get('/articles',async c=>{
  const q=z.string().max(100).safeParse(c.req.query('q')??'')
  if(!q.success)return error(c,400,'invalid_input')
  return ok(c,(await db(c,`SELECT id,title,version FROM v4_desk_articles WHERE workspace_id=? AND deleted_at IS NULL AND instr(lower(title),lower(?))>0
    ORDER BY title LIMIT 100`,ws(c),q.data).all()).results)
})
desk.get('/articles/:id',async c=>{
  const found=await db(c,`SELECT id,title,body,version FROM v4_desk_articles WHERE workspace_id=? AND id=? AND deleted_at IS NULL`,ws(c),c.req.param('id')).first()
  return found?ok(c,found):error(c,404,'not_found')
})
desk.post('/articles',manager,async c=>{
  const parsed=await input(c,article)
  if(parsed.response)return parsed.response
  const record=crypto.randomUUID()
  return save(c,db(c,`INSERT INTO v4_desk_articles(workspace_id,id,title,body)
    SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM v4_desk_articles WHERE workspace_id=?)<100`,
    ws(c),record,parsed.data.title,parsed.data.body,ws(c)),'create','desk-articles',record,true)
})
desk.put('/articles/:id',manager,async c=>{
  const parsed=await input(c,article.extend({version}))
  if(parsed.response)return parsed.response
  const record=c.req.param('id')
  return save(c,db(c,`UPDATE v4_desk_articles SET title=?,body=?,version=version+1 WHERE workspace_id=? AND id=? AND version=? AND deleted_at IS NULL`,
    parsed.data.title,parsed.data.body,ws(c),record,parsed.data.version),'update','desk-articles',record)
})
desk.delete('/articles/:id',manager,async c=>{
  const current=version.safeParse(Number(c.req.query('version')))
  if(!current.success)return error(c,400,'invalid_input')
  const record=c.req.param('id')
  return save(c,db(c,`UPDATE v4_desk_articles SET deleted_at=unixepoch(),version=version+1
    WHERE workspace_id=? AND id=? AND version=? AND deleted_at IS NULL`,ws(c),record,current.data),'delete','desk-articles',record)
})
