export function parseCsv(source: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let closed = false
  const pushCell = () => { row.push(cell); cell = ''; closed = false }
  const pushRow = () => { pushCell(); rows.push(row); row = [] }
  const text = source.replace(/^\uFEFF/,'')
  for (let index=0; index<text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[index+1] === '"') { cell += '"'; index++ }
      else { quoted = false; closed = true }
    } else if (char === ',') pushCell()
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index+1] === '\n') index++
      pushRow()
    } else if (char === '"' && !cell && !closed) quoted = true
    else if (char === '"' || closed) throw new Error('invalid_csv')
    else cell += char
  }
  if (quoted) throw new Error('invalid_csv')
  if (cell || row.length || closed) pushRow()
  return rows
}
export function csvCell(value: string | number | null) {
  const cell = value === null ? '' : String(value)
  const safe = typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell
  return '"' + safe.replaceAll('"','""') + '"'
}
