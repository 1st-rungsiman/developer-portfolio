import { expect,test } from '@playwright/test'

test('service desk enforces assignment, resolution history and internal notes', { tag: '@api' },async({request,baseURL})=>{
  const session=await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}}=await session.json()
  const headers={origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const base='/api/v1/desk'
  const path=base+'/tickets/sample-incident'
  const details=async()=>(await (await request.get(path,{headers})).json()).data
  const command=(action:string,version:number,extra={})=>request.post(path+'/'+action,{headers,data:{version,...extra}})
  expect((await details()).priority).toBe(1)
  expect((await command('resolve',1,{resolution:'Set up USB connection',root_cause:'Network disconnected'})).status()).toBe(409)
  expect((await request.put(path+'/assignment',{headers,data:{version:1,assignee_id:'missing'}})).status()).toBe(409)
  expect((await request.put(path+'/assignment',{headers,data:{version:1,assignee_id:'staff'}})).status()).toBe(200)
  expect((await command('start',2)).status()).toBe(200)
  expect((await command('resolve',3)).status()).toBe(400)
  expect((await command('resolve',3,{resolution:'Set up USB connection'})).status()).toBe(409)
  expect((await command('resolve',3,{resolution:'Set up USB connection',root_cause:'Network disconnected'})).status()).toBe(200)
  expect((await command('close',4)).status()).toBe(200)
  expect((await command('reopen',5)).status()).toBe(200)
  const reopened=await details()
  expect(reopened.state).toBe('in_progress')
  expect(reopened.reopen_count).toBe(1)
  expect(reopened.history.find((row:{state:string})=>row.state==='resolved').root_cause).toBe('Network disconnected')
  expect((await request.post(path+'/comments',{headers,data:{body:'Internal troubleshooting note',private:true}})).status()).toBe(201)
  expect((await request.post(path+'/comments',{headers,data:{body:'Public status update',private:false}})).status()).toBe(201)
  expect((await request.put('/api/v1/session/role',{headers,data:{role:'viewer'}})).status()).toBe(200)
  const comments=await request.get(path+'/comments',{headers})
  expect((await comments.json()).data.map((row:{body:string})=>row.body)).toEqual(['Public status update'])
  expect((await command('resolve',6,{resolution:'Fixed',root_cause:'Test'})).status()).toBe(403)
})

test('ticket entry computes priority and appears in the Kanban queue',async({page})=>{
  await page.goto('/suite/desk/tickets/new')
  await page.getByRole('button',{name:'TH / EN'}).click()
  await page.getByLabel('Name',{exact:true}).fill('Terminal keypad')
  await page.getByLabel('Description').fill('The counter keypad is unresponsive.')
  await page.getByLabel('Impact').selectOption('3')
  await page.getByLabel('Urgency').selectOption('2')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Terminal keypad'})).toBeVisible()
  await expect(page.getByText(/Incident · P2/)).toBeVisible()
  await page.getByRole('link',{name:'Kanban board'}).click()
  await expect(page.getByRole('link',{name:'Terminal keypad'})).toBeVisible()
})
