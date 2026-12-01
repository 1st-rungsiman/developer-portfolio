import assert from 'node:assert/strict'

const origin = process.env.SMOKE_ORIGIN
if (!origin) throw new Error('Set SMOKE_ORIGIN to the deployed Worker origin')
const base = new URL(origin).origin
const prefix = '/api/v1'
const check = async (path, status = 200, additional) => {
  const response = await fetch(new URL(path,base),additional)
  assert.equal(response.status,status,path)
  console.log(`${response.status} ${path}`)
  return response
}
const bootstrap = async () => {
  const response = await check(prefix+'/session',201,{method:'POST',headers:{origin:base}})
  const {data} = await response.json()
  return {origin:base,Cookie:response.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':data.csrf,'Content-Type':'application/json'}
}
await check('/')
await check('/api/health')
await check(prefix+'/health')
await check(prefix+'/openapi.json')
await check('/suite')
await check('/preview.png')
const first = await bootstrap()
const second = await bootstrap()
const directory = prefix+'/departments'
try {
  const payload = {name:'Release smoke '+crypto.randomUUID().slice(0,8)}
  const created = await check(directory,201,{method:'POST',headers:first,body:JSON.stringify(payload)})
  const {data:{id,version}} = await created.json()
  await check(directory+'/'+id,200,{headers:first})
  await check(directory+'/'+id,404,{headers:second})
  await check(directory+'/'+id,200,{method:'PUT',headers:first,body:JSON.stringify({...payload,version})})
  await check(directory+'/'+id+'?version=2',200,{method:'DELETE',headers:first})
  for(const path of ['finance/report','inventory/report','approvals/requests','desk/tickets','integrations/report']){
    await check(prefix+'/'+path,200,{headers:first})
  }
} finally {
  await Promise.all([first,second].map(headers=>check(prefix+'/session/reset',200,{method:'POST',headers})))
}
