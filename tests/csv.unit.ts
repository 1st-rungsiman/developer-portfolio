import { expect, it } from 'vitest'
import { csvCell, parseCsv } from '../server/csv'

it('parses quoted records, escaped quotation marks and embedded line breaks', () => {
  expect(parseCsv('a,b\r\n"x,y","line\n""two"""\r\n')).toEqual([['a','b'],['x,y','line\n"two"']])
})
it('rejects unterminated or trailing quoted field text', () => {
  expect(() => parseCsv('"x')).toThrow()
  expect(() => parseCsv('"x"bad')).toThrow()
})
it('neutralizes formula-like text in CSV exports', () => {
  expect(csvCell(' =2+2')).toBe('"\' =2+2"')
  expect(csvCell(-12)).toBe('"-12"')
})
