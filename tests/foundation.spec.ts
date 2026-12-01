import { expect, test } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'

const origin = 'http://localhost:8787'
async function bootstrap(request: APIRequestContext) {
  const result = await request.post('/api/v1/session', { headers: { origin } })
  expect(result.status()).toBe(201)
  expect(result.headers()['set-cookie']).toMatch(/HttpOnly/i)
  expect(result.headers()['set-cookie']).toMatch(/Secure/i)
  const { data } = await result.json()
  const cookie = result.headers()['set-cookie'].split(';')[0]
  return { origin, cookie, 'X-CSRF-Token': data.csrf }
}

test('workspace CRUD, optimistic concurrency, isolation and RBAC', { tag: '@api' }, async ({ playwright }) => {
  const owner = await playwright.request.newContext({ baseURL: origin })
  const outsider = await playwright.request.newContext({ baseURL: origin })
  try {
    const headers = await bootstrap(owner)
    const other = await bootstrap(outsider)
    const created = await owner.post('/api/v1/departments', { headers, data: { name: 'Accounting' } })
    expect(created.status()).toBe(201)
    const path = '/api/v1/departments/' + (await created.json()).data.id
    expect((await outsider.get(path, { headers: other })).status()).toBe(404)
    const updates = await Promise.all(['Finance','Accounting HQ'].map(name =>
      owner.put(path, { headers, data: { name, version: 1 } })))
    expect(updates.map(response => response.status()).sort()).toEqual([200,409])
    expect((await owner.delete(path + '?version=2', { headers: { ...headers, 'X-CSRF-Token': '' } })).status()).toBe(403)
    expect((await owner.delete(path + '?version=2', { headers: { ...headers, origin: 'https://example.test' } })).status()).toBe(403)
    expect((await owner.delete(path + '?version=2', { headers })).status()).toBe(200)
    expect((await owner.put('/api/v1/session/role', { headers, data: { role: 'viewer' } })).status()).toBe(200)
    expect((await owner.post('/api/v1/departments', { headers, data: { name: 'Blocked' } })).status()).toBe(403)
    expect((await owner.get('/api/v1/audit', { headers })).status()).toBe(403)
  } finally {
    await owner.dispose()
    await outsider.dispose()
  }
})

test('public portfolio and responsive suite', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#projects article')).toHaveCount(5)
  await expect(page.locator('#cases article')).toHaveCount(7)
  await page.getByRole('link', { name: 'Enterprise Suite' }).click()
  await expect(page.getByRole('heading', { name: 'ภาพรวม' })).toBeVisible()
  await page.getByRole('button', { name: 'TH / EN' }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await page.getByRole('link', { name: 'Departments', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Departments' })).toBeVisible()
  await expect(page.getByText('Operations')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
