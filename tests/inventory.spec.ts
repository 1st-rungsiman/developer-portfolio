import { expect,test } from '@playwright/test'

test('inventory isolates unique SKUs and prevents concurrent over-issue', { tag: '@api' },async({request,baseURL})=>{
  const session=await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}}=await session.json()
  const headers={origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const base='/api/v1/inventory'
  const create={sku:'kb-100',name:'Duplicate',category_id:'peripherals',supplier_id:null,reorder_point:1}
  expect((await request.post(base+'/products',{headers,data:create})).status()).toBe(409)
  const created=await request.post(base+'/products',{headers,data:{...create,sku:'NEW-1'}})
  expect(created.status()).toBe(201)
  expect((await request.get(base+'/products/'+(await created.json()).data.id,{headers})).status()).toBe(200)
  const movement={product_id:'keyboard',kind:'transfer',from_id:'central',to_id:'branch',quantity:7,reason:'Rebalance'}
  const transfers=await Promise.all([1,2].map(()=>request.post(base+'/movements',{headers,data:movement})))
  expect(transfers.map(result=>result.status()).sort()).toEqual([201,409])
  const getStock=async()=>(await (await request.get(base+'/stock/keyboard',{headers})).json()).data
  const balances=await getStock()
  const central=balances.warehouses.find((row:{id:string})=>row.id==='central')
  expect(central.quantity).toBe(5)
  expect(balances.warehouses.find((row:{id:string})=>row.id==='branch').quantity).toBe(7)
  const count={...movement,kind:'count',from_id:null,to_id:'central',quantity:3,expected_sequence:central.latest}
  expect((await request.post(base+'/movements',{headers,data:count})).status()).toBe(201)
  expect((await request.post(base+'/movements',{headers,data:count})).status()).toBe(409)
  expect((await getStock()).warehouses.find((row:{id:string})=>row.id==='central').quantity).toBe(3)
  expect((await request.post('/api/v1/session/reset',{headers})).status()).toBe(200)
  expect((await getStock()).warehouses.find((row:{id:string})=>row.id==='central').quantity).toBe(12)
})

test('stock card records a receipt in the browser',async({page})=>{
  await page.goto('/suite/inventory')
  await page.getByRole('button',{name:'TH / EN'}).click()
  await page.getByRole('link',{name:'Keyboard'}).click()
  await expect(page.getByRole('heading',{name:'Stock card'})).toBeVisible()
  await page.getByLabel('Destination warehouse').selectOption('central')
  await page.getByRole('spinbutton',{name:'Quantity',exact:true}).fill('4')
  await page.getByLabel('Reason').fill('Restock')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByRole('cell',{name:'Restock'})).toBeVisible()
})
