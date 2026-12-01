import { expect,test } from '@playwright/test'

test('approved operations log normalized data and permit one retry with the original correlation', { tag: '@api' },async({request,baseURL})=>{
  const session=await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}}=await session.json()
  const headers={origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const base='/api/v1/integrations'
  const send=(data:unknown)=>request.post(base+'/playground',{headers,data})
  expect((await send({endpoint_id:'https://example.test',payload:{}})).status()).toBe(404)
  expect((await send({endpoint_id:'health',url:'https://example.test'})).status()).toBe(400)
  expect((await send({endpoint_id:'webhook',payload:{event:'purchase.approved',scenario:'success',extra:'test'}})).status()).toBe(400)
  const result=await send({endpoint_id:'webhook',payload:{event:'purchase.approved',scenario:'temporary_failure'}})
  expect(result.status()).toBe(201)
  const {data}=await result.json()
  expect(data.status).toBe(503)
  expect(data.latency_ms).toBeGreaterThanOrEqual(0)
  expect(result.headers()['x-correlation-id']).toBe(data.correlation_id)
  const path=base+'/runs/'+data.id
  const attempts=await Promise.all([1,2].map(()=>request.post(path+'/retry',{headers})))
  expect(attempts.map(attempt=>attempt.status()).sort()).toEqual([201,409])
  const retry=(await attempts.find(attempt=>attempt.status()===201)!.json()).data
  expect(retry.correlation_id).toBe(data.correlation_id)
  expect(retry.status).toBe(202)
  expect(retry.attempt).toBe(2)
  const report=await request.get(base+'/report',{headers})
  expect((await report.json()).data[0]).toMatchObject({target:'webhook',total:2,successes:1})
  const history=await request.get(base+'/runs?correlation='+data.correlation_id,{headers})
  expect((await history.json()).data).toHaveLength(2)
  const spec=await request.get('/api/v1/openapi.json')
  expect((await spec.json()).paths['/integrations/playground'].post.requestBody.required).toBe(true)
  expect((await request.post('/api/v1/session/reset',{headers})).status()).toBe(200)
  expect((await request.get(path,{headers})).status()).toBe(404)
})

test('REST playground displays an actual internal response and run details',async({page})=>{
  await page.goto('/suite/integrations/playground')
  await page.getByRole('button',{name:'TH / EN'}).click()
  await page.getByLabel('Approved target').selectOption('inventory')
  await page.getByRole('button',{name:'Send request'}).click()
  await expect(page.getByText('HTTP 200',{exact:true})).toBeVisible()
  await expect(page.locator('pre')).toContainText('"products": 2')
  await page.getByRole('link',{name:'View log'}).click()
  await expect(page.getByText('Correlation ID')).toBeVisible()
})
