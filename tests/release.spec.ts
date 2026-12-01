import { AxeBuilder } from '@axe-core/playwright'
import { expect,test } from '@playwright/test'

test('portfolio SEO, PNG and demo route links are available',async({page,request})=>{
  await page.goto('/')
  await expect(page.locator('#projects a.cta')).toHaveCount(5)
  await expect(page.locator('#projects a.cta').first()).toHaveAttribute('href','/suite/finance')
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content',/\/preview\.png$/)
  await expect(page.getByRole('link',{name:'rungsiman.work@gmail.com'})).toHaveAttribute('href','mailto:rungsiman.work@gmail.com')
  const preview=await request.get('/preview.png')
  expect(preview.status()).toBe(200)
  expect(preview.headers()['content-type']).toContain('image/png')
  const png=await preview.body()
  expect(png.subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]))
  expect(png.readUInt32BE(16)).toBe(1200)
  expect(png.readUInt32BE(20)).toBe(630)
  await page.goto('/?demo=legacy#work')
  await expect(page.locator('#projects button')).toHaveCount(5)
  await page.locator('#projects button').first().click()
  await expect(page.locator('#modal .demo-form')).toBeVisible()
})

test('suite routes fit desktop, tablet and phone and pass scoped accessibility checks',async({page})=>{
  const routes=['/suite','/suite/finance','/suite/inventory','/suite/approvals','/suite/desk','/suite/integrations','/suite/profile']
  const failures:string[]=[]
  const response=await page.goto('/suite')
  expect(response?.headers()['content-security-policy']).toContain("script-src 'self'")
  await page.getByRole('button',{name:'TH / EN'}).click()
  for(const route of routes){
    await page.goto(route)
    await expect(page.getByRole('heading',{level:1})).toBeVisible()
    await expect(page.locator('main [role="alert"]')).toHaveCount(0)
    await expect(page.getByText('Loading…',{exact:true})).toHaveCount(0)
    const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
    failures.push(...results.violations.map(violation=>route+': '+violation.id))
    for(const width of [1440,820,390]){
      await page.setViewportSize({width,height:900})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),route+' at '+width).toBeLessThanOrEqual(width)
    }
  }
  expect(failures).toEqual([])
})

test('directory bulk deletion is atomic and CSV includes scoped records', { tag: '@api' },async({request,baseURL})=>{
  const session=await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}}=await session.json()
  const headers={origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const base='/api/v1/master-data'
  const newRow=async(name:string)=>{
    const created=await request.post(base,{headers,data:{name}})
    expect(created.status()).toBe(201)
    return (await created.json()).data
  }
  const a=await newRow('Item A')
  const b=await newRow('Item B')
  const requestBulk=(records:{id:string;version:number}[])=>request.post(base+'/bulk-delete',{headers,data:{records}})
  expect((await requestBulk([a,{...b,version:99}])).status()).toBe(409)
  expect(await (await request.get(base+'/export.csv',{headers})).text()).toContain('Item A')
  expect((await requestBulk([a,b])).status()).toBe(200)
  const csv=await (await request.get(base+'/export.csv',{headers})).text()
  expect(csv).not.toContain('Item A')
  expect(csv).not.toContain('Item B')
})

test('API validation, workspace authorization and bounded bodies reject invalid requests', { tag: '@api' },async({request,baseURL})=>{
  expect((await request.get('/api/v1/departments')).status()).toBe(401)
  const session=await request.post('/api/v1/session',{headers:{origin:baseURL!}})
  const {data:{csrf}}=await session.json()
  const headers={origin:baseURL!,'X-CSRF-Token':csrf,cookie:session.headers()['set-cookie'].split(';')[0]}
  const base='/api/v1/departments'
  expect((await request.post(base,{headers,data:{name:'x'.repeat(33000)}})).status()).toBe(413)
  expect((await request.post(base,{headers,data:{name:'',workspace_id:'another'}})).status()).toBe(400)
  expect((await request.get(base+'?page=0',{headers})).status()).toBe(400)
  expect((await request.get(base,{headers:{...headers,cookie:'__Host-portfolio-v4='+('0'.repeat(73))}})).status()).toBe(401)
})

test('release smoke script runs against a deployed-style Worker', { tag: '@api' }, async ({baseURL}) => {
  const { promisify } = await import('node:util')
  const { execFile } = await import('node:child_process')
  const { stdout } = await promisify(execFile)(process.execPath,['scripts/smoke.mjs'],{
    env:{...process.env,SMOKE_ORIGIN:baseURL},timeout:15000,
  })
  expect(stdout).toContain('200 /api/v1/health')
  expect(stdout).toContain('200 /api/v1/integrations/report')
  expect(stdout).toContain('404 /api/v1/departments/')
})
