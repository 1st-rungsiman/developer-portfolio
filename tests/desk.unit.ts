import { expect,it } from 'vitest'
import { priority } from '../server/desk'
it('maps all nine impact and urgency combinations',()=>{
  expect([1,2,3].map(impact=>[1,2,3].map(urgency=>priority(impact,urgency)))).toEqual([[4,4,3],[4,3,2],[3,2,1]])
})
