import { expect, test } from '@playwright/test'

test('finance posts and reverses ledger entries atomically', { tag: '@api' }, async ({request,baseURL}) => {
  const session = await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  expect(session.status()).toBe(201)
  const {data:{csrf}} = await session.json()
  const headers = {origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const transactions = '/api/v1/finance/transactions'
  const report = '/api/v1/finance/report'
  const entry = {
    memo:'Equipment',amount_minor:12345,source_id:'bank',destination_id:null,category_id:'supplies',
    department_id:'operations',payment_reference:'TEST-1',accounting_date:new Date().toISOString().slice(0,10),
  }
  const opening = (await (await request.get(report,{headers})).json()).data.accounts.find((a:{id:string})=>a.id==='bank').balance_minor
  expect(opening).toBe(2200000)
  expect((await request.post(transactions,{headers,data:{...entry,amount_minor:1.5}})).status()).toBe(400)
  expect((await request.post(transactions,{headers,data:{...entry,source_id:'other-workspace'}})).status()).toBe(409)
  const created = await request.post(transactions,{headers,data:entry})
  expect(created.status()).toBe(201)
  const path = transactions+'/'+(await created.json()).data.id
  expect((await request.post(path+'/post',{headers,data:{version:1}})).status()).toBe(409)
  expect((await request.post(path+'/submit',{headers,data:{version:1}})).status()).toBe(200)
  expect((await request.post(path+'/approve',{headers,data:{version:2}})).status()).toBe(200)
  const posted = await Promise.all([1,2].map(()=>request.post(path+'/post',{headers,data:{version:3}})))
  expect(posted.map(result=>result.status()).sort()).toEqual([200,409])
  expect((await request.put(path,{headers,data:{...entry,version:4}})).status()).toBe(409)
  expect((await request.delete(path+'?version=4',{headers})).status()).toBe(409)
  const balance = async ()=>(await (await request.get(report,{headers})).json()).data.accounts.find((a:{id:string})=>a.id==='bank').balance_minor
  expect(await balance()).toBe(opening-12345)
  const paid = await Promise.all(['A','B'].map(reference=>request.post(path+'/payments',{headers,data:{
    amount_minor:10000,reference,paid_on:entry.accounting_date,
  }})))
  expect(paid.map(result=>result.status()).sort()).toEqual([200,409])
  expect((await (await request.get(path+'/payments',{headers})).json()).data).toHaveLength(1)
  const reversed = await Promise.all([1,2].map(()=>request.post(path+'/reverse',{headers})))
  expect(reversed.map(result=>result.status()).sort()).toEqual([200,409])
  expect(await balance()).toBe(opening)

  const reset = await request.post('/api/v1/session/reset',{headers})
  expect(reset.status()).toBe(200)
  expect((await request.get(path,{headers})).status()).toBe(404)
  expect(await balance()).toBe(opening)
})

test('finance CSV import rejects invalid batches without partial writes', { tag: '@api' }, async ({ request, baseURL }) => {
  const session = await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}} = await session.json()
  const headers = {origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const path = '/api/v1/finance/csv'
  const exportResponse = await request.get(path,{headers})
  expect(exportResponse.status()).toBe(200)
  const heading = (await exportResponse.text()).split('\r\n')[0]
  const data = heading+'\r\nImport 1,100,bank,,supplies,operations,,2026-09-01'
  const failed = await request.post(path,{headers,data:{csv:data+'\r\nImport 2,100,missing,,supplies,operations,,2026-09-01'}})
  expect(failed.status()).toBe(409)
  expect(await (await request.get(path,{headers})).text()).not.toContain('Import 1')
  const success = await request.post(path,{headers,data:{csv:data}})
  expect(success.status()).toBe(201)
  expect((await success.json()).data.imported).toBe(1)
  expect(await (await request.get(path,{headers})).text()).toContain('Import 1')
})

test('staff can enter a draft through the financial UI', async ({page}) => {
  await page.goto('/suite/finance/transactions/new')
  await page.getByRole('button',{name:'TH / EN'}).click()
  await page.getByLabel('Demo role').selectOption('staff')
  await page.getByLabel('Description').fill('Office chair')
  await page.getByLabel('Amount (THB)').fill('123.45')
  await page.getByLabel('Source account').selectOption('bank')
  await page.getByLabel('Category').selectOption('supplies')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Office chair'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Submit',exact:true})).toBeVisible()
})
