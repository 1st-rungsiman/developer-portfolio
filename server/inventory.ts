import { Hono } from 'hono'
import { z } from 'zod'
import { audit,error,input,ok,permit } from './session'
import type { ApiContext,Env } from './session'

export const inventory = new Hono<Env>().basePath('/inventory')
const ws = (c:ApiContext)=>c.get('session').id
const sql = (c:ApiContext,query:string,...args:unknown[])=>c.env.DB.prepare(query).bind(...args)
const id = z.string().min(1).max(64)
const units = z.number().int().min(0).max(1_000_000)
const version = z.number().int().positive()
const product = z.object({
  name:z.string().trim().min(1).max(100),sku:z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9._-]+$/),
  category_id:id,supplier_id:id.nullable(),reorder_point:units,
}).strict()
const productFields = 'id,name,sku,category_id,supplier_id,reorder_point,version'

async function change(c:ApiContext,statement:D1PreparedStatement,action:string,resource:string,record:string,created=false) {
  try {
    const [result] = await c.env.DB.batch([statement,audit(c,action,resource,record)])
    if (!result.meta.changes) return error(c,409,'stale_record')
    return ok(c,{id:record},created?201:200)
  } catch (e) {
    if (e instanceof Error && e.message.includes('insufficient_stock')) return error(c,409,'insufficient_stock')
    if (e instanceof Error && e.message.includes('constraint failed')) return error(c,409,'constraint_conflict')
    throw e
  }
}

inventory.get('/products',async c=>{
  const parsed=z.object({q:z.string().max(100).default(''),page:z.coerce.number().int().min(1).max(10).default(1),
    sort:z.enum(['asc','desc']).default('asc')}).safeParse(c.req.query())
  if (!parsed.success) return error(c,400,'invalid_input')
  const {q,page,sort}=parsed.data
  const filter='WHERE workspace_id=? AND (instr(lower(name),lower(?))>0 OR instr(lower(sku),lower(?))>0)'
  const [rows,total]=await c.env.DB.batch([
    sql(c,`SELECT ${productFields} FROM v4_inventory_products ${filter} ORDER BY sku ${sort},id LIMIT 20 OFFSET ?`,ws(c),q,q,(page-1)*20),
    sql(c,`SELECT count(*) total FROM v4_inventory_products ${filter}`,ws(c),q,q),
  ])
  return c.json({data:rows.results,pagination:{page,pageSize:20,total:(total.results[0] as {total:number}).total},requestId:c.get('requestId')})
})
inventory.get('/products/:id',async c=>{
  const row=await sql(c,`SELECT ${productFields} FROM v4_inventory_products WHERE workspace_id=? AND id=?`,ws(c),c.req.param('id')).first()
  return row?ok(c,row):error(c,404,'not_found')
})
inventory.post('/products',permit('admin','manager'),async c=>{
  const parsed=await input(c,product)
  if(parsed.response)return parsed.response
  const record=crypto.randomUUID()
  const {name,sku,category_id,supplier_id,reorder_point}=parsed.data
  return change(c,sql(c,`INSERT INTO v4_inventory_products(workspace_id,id,name,sku,category_id,supplier_id,reorder_point)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_inventory_products WHERE workspace_id=?)<100`,
    ws(c),record,name,sku,category_id,supplier_id,reorder_point,ws(c)),'create','inventory-products',record,true)
})
inventory.put('/products/:id',permit('admin','manager'),async c=>{
  const parsed=await input(c,product.extend({version}))
  if(parsed.response)return parsed.response
  const {name,sku,category_id,supplier_id,reorder_point,version:current}=parsed.data
  const record=c.req.param('id')
  return change(c,sql(c,`UPDATE v4_inventory_products SET name=?,sku=?,category_id=?,supplier_id=?,reorder_point=?,version=version+1
    WHERE workspace_id=? AND id=? AND version=?`,name,sku,category_id,supplier_id,reorder_point,ws(c),record,current),
    'update','inventory-products',record)
})
inventory.delete('/products/:id',permit('admin','manager'),async c=>{
  const parsed=version.safeParse(Number(c.req.query('version')))
  if(!parsed.success)return error(c,400,'invalid_input')
  const record=c.req.param('id')
  return change(c,sql(c,'DELETE FROM v4_inventory_products WHERE workspace_id=? AND id=? AND version=?',ws(c),record,parsed.data),
    'delete','inventory-products',record)
})

const movement = z.object({
  product_id:id,kind:z.enum(['receipt','issue','transfer','adjustment','count']),
  from_id:id.nullable(),to_id:id.nullable(),quantity:units,
  expected_sequence:z.number().int().nonnegative().optional(),reason:z.string().trim().min(1).max(120),
}).strict()
inventory.post('/movements',permit('admin','manager','staff'),async c=>{
  const parsed=await input(c,movement)
  if(parsed.response)return parsed.response
  const {product_id,kind,from_id,to_id,quantity,reason,expected_sequence}=parsed.data
  if((kind==='adjustment'||kind==='count') && c.get('session').role==='staff')return error(c,403,'forbidden')
  const record=crypto.randomUUID()
  if(kind==='count'){
    if(from_id || !to_id || expected_sequence===undefined)return error(c,400,'invalid_input')
    return change(c,sql(c,`WITH balance AS (
      SELECT COALESCE(SUM(CASE WHEN to_id=? THEN quantity ELSE -quantity END),0) AS current,
             COALESCE(MAX(sequence),0) AS latest
      FROM v4_inventory_movements WHERE workspace_id=? AND product_id=? AND (from_id=? OR to_id=?)
    ) INSERT INTO v4_inventory_movements(id,workspace_id,product_id,kind,from_id,to_id,quantity,counted_quantity,reason)
      SELECT ?,?,?,'count',CASE WHEN ?>=current THEN NULL ELSE ? END,
             CASE WHEN ?>=current THEN ? ELSE NULL END,ABS(?-current),?,?
      FROM balance WHERE latest=? AND (SELECT COUNT(*) FROM v4_inventory_movements WHERE workspace_id=?)<500`,
      to_id,ws(c),product_id,to_id,to_id,record,ws(c),product_id,quantity,to_id,quantity,to_id,quantity,quantity,reason,expected_sequence,ws(c)),
      'count','inventory-movements',record,true)
  }
  const valid={receipt:!from_id && Boolean(to_id),issue:Boolean(from_id) && !to_id,
    transfer:Boolean(from_id && to_id && from_id!==to_id),adjustment:Boolean(from_id)!==Boolean(to_id)}
  if(!quantity || !valid[kind])return error(c,400,'invalid_input')
  return change(c,sql(c,`INSERT INTO v4_inventory_movements(id,workspace_id,product_id,kind,from_id,to_id,quantity,reason)
    SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM v4_inventory_movements WHERE workspace_id=?)<500`,
    record,ws(c),product_id,kind,from_id,to_id,quantity,reason,ws(c)),'create','inventory-movements',record,true)
})
inventory.get('/stock/:id',async c=>{
  const item=await sql(c,'SELECT id FROM v4_inventory_products WHERE workspace_id=? AND id=?',ws(c),c.req.param('id')).first()
  if (!item) return error(c,404,'not_found')
  const [warehouses,movements]=await c.env.DB.batch([
    sql(c,`SELECT w.id,w.name,COALESCE(SUM(CASE WHEN m.to_id=w.id THEN m.quantity ELSE -m.quantity END),0) quantity,
      COALESCE(MAX(m.sequence),0) latest
      FROM v4_inventory_warehouses w LEFT JOIN v4_inventory_movements m ON m.workspace_id=w.workspace_id
      AND m.product_id=? AND (m.from_id=w.id OR m.to_id=w.id) WHERE w.workspace_id=? GROUP BY w.id,w.name ORDER BY w.name`,
      c.req.param('id'),ws(c)),
    sql(c,`SELECT id,kind,from_id,to_id,quantity,counted_quantity,reason,created_at FROM v4_inventory_movements
      WHERE workspace_id=? AND product_id=? ORDER BY sequence DESC LIMIT 100`,ws(c),c.req.param('id')),
  ])
  return ok(c,{warehouses:warehouses.results,movements:movements.results})
})
inventory.get('/report',async c=>{
  const result=await sql(c,`SELECT p.id,p.sku,p.name,p.reorder_point,
     COALESCE(SUM(CASE WHEN m.kind='transfer' THEN 0 WHEN m.to_id IS NOT NULL THEN m.quantity ELSE -m.quantity END),0) stock
     FROM v4_inventory_products p LEFT JOIN v4_inventory_movements m ON m.workspace_id=p.workspace_id AND m.product_id=p.id
     WHERE p.workspace_id=? GROUP BY p.id ORDER BY p.sku`,ws(c)).all()
  return ok(c,result.results)
})
