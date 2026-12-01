import { expect,test } from '@playwright/test'

test('workflow snapshots, sequential stages and parallel approvals enforce actor and version', { tag: '@api' },async({request,baseURL})=>{
  const session=await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}}=await session.json()
  const headers={origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const base='/api/v1/approvals'
  const setRole=async(role:string)=>expect((await request.put('/api/v1/session/role',{headers,data:{role}})).status()).toBe(200)
  const command=(path:string,action:string,version:number,task_role?:string,note='')=>request.post(path+'/'+action,{headers,data:{version,task_role,note}})
  const pending=base+'/requests/sample-purchase'
  await setRole('staff')
  expect((await command(pending,'submit',1)).status()).toBe(200)
  expect((await command(pending,'approve',2,'manager')).status()).toBe(409)
  await setRole('admin')
  const parallel=[{minimum_minor:0,position:1,role:'manager',sla_hours:24},{minimum_minor:0,position:1,role:'admin',sla_hours:24}]
  expect((await request.put(base+'/types/purchase',{headers,data:{name:'Purchase request',rules:parallel,version:1}})).status()).toBe(200)
  expect((await command(pending,'approve',2,'admin')).status()).toBe(409)
  await setRole('manager')
  const inbox=await request.get(base+'/requests?view=inbox',{headers})
  expect((await inbox.json()).data).toHaveLength(1)
  const competing=await Promise.all([1,2].map(()=>command(pending,'approve',2,'manager')))
  expect(competing.map(response=>response.status()).sort()).toEqual([200,409])
  await setRole('admin')
  expect((await command(pending,'approve',3,'admin')).status()).toBe(200)
  const first=(await (await request.get(pending,{headers})).json()).data
  expect(first.workflow_version).toBe(1)
  expect(first.state).toBe('approved')
  expect(first.tasks.map((task:{position:number})=>task.position)).toEqual([1,2])
  await setRole('staff')
  const created=await request.post(base+'/requests',{headers,data:{title:'New purchase',description:'Test',type_id:'purchase',amount_minor:1000}})
  const next=base+'/requests/'+(await created.json()).data.id
  expect((await command(next,'submit',1)).status()).toBe(200)
  await setRole('admin')
  const second=(await (await request.get(next,{headers})).json()).data
  expect(second.workflow_version).toBe(2)
  expect(second.tasks.filter((task:{activated_at:number|null})=>task.activated_at!==null)).toHaveLength(2)
  expect((await command(next,'return',2,'admin','Please add a quote')).status()).toBe(200)
  await setRole('staff')
  expect((await command(next,'submit',3)).status()).toBe(200)
  await setRole('manager')
  expect((await request.put(base+'/delegations',{headers,data:{delegate:'admin',hours:1}})).status()).toBe(200)
  await setRole('admin')
  expect((await command(next,'approve',4,'manager')).status()).toBe(200)
  expect((await command(next,'approve',5,'admin')).status()).toBe(409)
  await setRole('staff')
  expect((await command(next,'cancel',5)).status()).toBe(200)
})

test('request owner submits from the browser and sees the timeline',async({page})=>{
  await page.goto('/suite/approvals/requests/sample-purchase')
  await page.getByRole('button',{name:'TH / EN'}).click()
  await page.getByLabel('Demo role').selectOption('staff')
  await page.getByRole('button',{name:'Submit',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Timeline'})).toBeVisible()
  await expect(page.getByText('Workflow version 1')).toBeVisible()
  await expect(page.getByText('Submitted · Staff')).toBeVisible()
})
