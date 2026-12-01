import { describe, expect, it } from 'vitest'
import { roles } from '../server/session'

describe('demo roles', () => {
  it('accepts all four supported roles', () => {
    for (const role of ['admin','manager','staff','viewer']) expect(roles.parse(role)).toBe(role)
  })
  it('rejects infrastructure roles', () => {
    expect(roles.safeParse('owner').success).toBe(false)
  })
})
