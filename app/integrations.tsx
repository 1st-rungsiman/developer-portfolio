import { useState } from 'react'
import { Link,Routes,Route,useNavigate,useParams } from 'react-router-dom'
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import type { Session } from './api'
import { Button } from './ui'

type Target='health'|'inventory'|'webhook'
type Endpoint={id:string;name:string;target:Target;enabled:number;version:number}
type Run={id:string;endpoint_id:string;target:Target;correlation_id:string;parent_id:string|null;attempt:number;
  status:number;latency_ms:number;created_at:number;request_json:string;response_json:string}
type RunResult=Pick<Run,'id'|'status'|'latency_ms'|'correlation_id'|'attempt'> & {response:unknown}
type Metrics={target:Target;total:number;successes:number;average_ms:number;maximum_ms:number}
const base='/integrations'
const managers=(session:Session)=>session.role==='admin'||session.role==='manager'
const card='space-y-4 rounded-lg border border-slate-200 bg-white p-5'
const specs={health:'GET /health',inventory:'GET /inventory',webhook:'POST /webhook'}

function ErrorState({error,pending}:{error?:Error|null;pending?:boolean}){
  const {t}=useTranslation()
  return error?<p role="alert" className="rounded-md bg-red-50 p-3 text-red-900">{t(error.message,{defaultValue:t('error')})}</p>:
    pending?<p role="status">{t('loading')}</p>:null
}
export function Integrations({session}:{session:Session}){
  const {t}=useTranslation()
  return <div className="space-y-5">
    <nav aria-label={t('integrations')} className="flex flex-wrap gap-4 border-b border-slate-200 pb-3 text-sm">
      {['dashboard','endpoints','playground','history','documentation'].map(path=><Link key={path} to={path==='dashboard'?base:base+'/'+path}>{t(path)}</Link>)}
    </nav>
    <Routes>
      <Route index element={<Dashboard/>}/>
      <Route path="endpoints" element={<EndpointList session={session}/>}/>
      <Route path="endpoints/new" element={<EndpointForm session={session}/>}/>
      <Route path="endpoints/:id" element={<EndpointDetail session={session}/>}/>
      <Route path="endpoints/:id/edit" element={<EndpointDetail session={session} edit/>}/>
      <Route path="playground" element={<Playground session={session}/>}/>
      <Route path="history" element={<History/>}/>
      <Route path="history/:id" element={<RunDetail session={session}/>}/>
      <Route path="documentation" element={<Documentation/>}/>
    </Routes>
  </div>
}
function Dashboard(){
  const {t}=useTranslation()
  const query=useQuery({queryKey:['integrations','report'],queryFn:()=>api<Metrics[]>('integrations/report')})
  if(!query.data)return <ErrorState error={query.error} pending={query.isPending}/>
  return <div className="grid gap-4 md:grid-cols-3">
    {query.data.data.map(row=><section className={card} key={row.target}>
      <h2 className="font-semibold">{specs[row.target]}</h2>
      <dl className="grid grid-cols-2 gap-2">
        <dt>{t('request_count')}</dt><dd>{row.total}</dd><dt>{t('success_rate')}</dt><dd>{Math.round(row.successes/row.total*100)}%</dd>
        <dt>{t('average_ms')}</dt><dd>{row.average_ms.toFixed(2)}</dd><dt>{t('maximum_ms')}</dt><dd>{row.maximum_ms}</dd>
      </dl>
    </section>)}
    {!query.data.data.length&&<p>{t('empty')}</p>}
  </div>
}
function EndpointList({session}:{session:Session}){
  const {t}=useTranslation()
  const [q,setQ]=useState('')
  const query=useQuery({queryKey:['integrations','endpoints',q],queryFn:()=>api<Endpoint[]>('integrations/endpoints?'+new URLSearchParams({q}))})
  return <div className="space-y-3"><div className="flex flex-wrap justify-between gap-3">
    <input type="search" aria-label={t('search')} placeholder={t('search')} maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/>
    {managers(session)&&<Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to={base+'/endpoints/new'}>{t('create')}</Link>}</div>
    <ErrorState error={query.error} pending={query.isPending}/>
    {query.data&&<div className="overflow-auto rounded-lg border border-slate-200 bg-white"><table className="w-full">
      <thead><tr>{['name','target','state'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
      <tbody>{query.data.data.map(row=><tr key={row.id}><td><Link to={base+'/endpoints/'+row.id}>{row.name}</Link></td>
        <td><code>{specs[row.target]}</code></td><td>{t(row.enabled?'enabled':'disabled')}</td></tr>)}</tbody></table>
      {!query.data.data.length&&<p className="p-4">{t('empty')}</p>}
    </div>}
  </div>
}
function EndpointDetail({session,edit}:{session:Session;edit?:boolean}){
  const {t}=useTranslation()
  const {id}=useParams()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const query=useQuery({queryKey:['integrations','endpoint',id],queryFn:()=>api<Endpoint>('integrations/endpoints/'+id)})
  const row=query.data?.data
  const remove=useMutation({
    mutationFn:()=>api('integrations/endpoints/'+id+'?version='+row?.version,'DELETE',session.csrf),
    onSuccess:async()=>{await cache.invalidateQueries({queryKey:['integrations']});navigate(base+'/endpoints')},
  })
  if(!row)return <ErrorState error={query.error} pending={query.isPending}/>
  if(edit&&managers(session))return <EndpointForm session={session} row={row}/>
  return <section className={card}><h2 className="text-xl font-semibold">{row.name}</h2><p>{specs[row.target]} · {t(row.enabled?'enabled':'disabled')}</p>
    {managers(session)&&<div className="flex gap-3"><Link to={base+'/endpoints/'+row.id+'/edit'}>{t('edit')}</Link>
      <Button variant="outline" disabled={remove.isPending} onClick={()=>{if(window.confirm(t('confirmDelete')))remove.mutate()}}>{t('delete')}</Button></div>}
    <ErrorState error={remove.error}/>
  </section>
}
type Details={name:string;target:Target;enabled:boolean}
function EndpointForm({session,row}:{session:Session;row?:Endpoint}){
  const {t}=useTranslation()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const form=useForm<Details>({defaultValues:{name:row?.name??'',target:row?.target??'health',enabled:row?Boolean(row.enabled):true}})
  const save=useMutation({
    mutationFn:(values:Details)=>api<{id:string}>('integrations/endpoints'+(row?'/'+row.id:''),row?'PUT':'POST',session.csrf,
      {...values,...(row?{version:row.version}:{})}),
    onSuccess:async result=>{await cache.invalidateQueries({queryKey:['integrations']});navigate(base+'/endpoints/'+result.data.id)},
  })
  if(!managers(session))return <ErrorState error={new Error('forbidden')}/>
  return <form className={card+' max-w-xl'} onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <label className="grid gap-1">{t('name')}<input required maxLength={100} {...form.register('name')}/></label>
    <label className="grid gap-1">{t('target')}<select {...form.register('target')}>
      {Object.entries(specs).map(([key,spec])=><option key={key} value={key}>{spec}</option>)}</select></label>
    <label className="flex items-center gap-2"><input type="checkbox" {...form.register('enabled')}/>{t('enabled')}</label>
    <ErrorState error={save.error}/><Button disabled={save.isPending}>{t('save')}</Button>
  </form>
}
function JsonView({title,value}:{title:string;value:unknown}){
  return <section className="min-w-0"><h3 className="mb-2 font-semibold">{title}</h3>
    <pre className="overflow-auto whitespace-pre-wrap break-words rounded-md bg-slate-100 p-4 text-sm">{JSON.stringify(value,null,2)}</pre></section>
}
function Playground({session}:{session:Session}){
  const {t}=useTranslation()
  const cache=useQueryClient()
  const query=useQuery({queryKey:['integrations','endpoints',''],queryFn:()=>api<Endpoint[]>('integrations/endpoints')})
  const [selected,setSelected]=useState('')
  const [payload,setPayload]=useState('{}')
  const [validation,setValidation]=useState(false)
  const current=query.data?.data.find(row=>row.id===selected&&row.enabled)
  const send=useMutation({
    mutationFn:(data:unknown)=>api<RunResult>('integrations/playground','POST',session.csrf,{endpoint_id:selected,payload:data}),
    onSuccess:()=>cache.invalidateQueries({queryKey:['integrations']}),
  })
  if(session.role==='viewer')return <ErrorState error={new Error('forbidden')}/>
  return <div className="grid gap-4 lg:grid-cols-2">
    <form className={card} onSubmit={e=>{
      e.preventDefault();let data:unknown
      try{data=JSON.parse(payload)}catch{setValidation(true);return}
      setValidation(false);send.mutate(data)
    }}>
      <label className="grid gap-1">{t('target')}<select required value={selected} onChange={e=>{
        const item=query.data?.data.find(row=>row.id===e.target.value);setSelected(e.target.value)
        setPayload(item?.target==='webhook'?JSON.stringify({event:'purchase.approved',scenario:'temporary_failure'},null,2):'{}')
        send.reset();setValidation(false)
      }}><option value="">{t('none')}</option>{query.data?.data.filter(row=>row.enabled).map(row=>
        <option key={row.id} value={row.id}>{row.name} · {specs[row.target]}</option>)}</select></label>
      <label className="grid gap-1">{t('request_json')}<textarea className="min-h-40 rounded-md border border-slate-300 p-2 font-mono"
        maxLength={1024} value={payload} onChange={e=>setPayload(e.target.value)}/></label>
      <Button disabled={!current||send.isPending}>{t('send_request')}</Button>
      <ErrorState error={validation?new Error('invalid_json'):query.error??send.error} pending={query.isPending||send.isPending}/>
    </form>
    <div className={card}>{send.data?<><div className="flex flex-wrap gap-3 text-sm" role="status">
      <strong>HTTP {send.data.data.status}</strong><span>{send.data.data.latency_ms} ms</span></div>
      <JsonView title={t('response_json')} value={send.data.data.response}/>
      <Link to={base+'/history/'+send.data.data.id}>{t('view_log')}</Link>
    </>:<p>{t('awaiting_response')}</p>}</div>
  </div>
}
function History(){
  const {t,i18n}=useTranslation()
  const [page,setPage]=useState(1)
  const [outcome,setOutcome]=useState('')
  const [correlation,setCorrelation]=useState('')
  const query=useQuery({queryKey:['integrations','runs',page,outcome,correlation],
    queryFn:()=>api<Run[]>('integrations/runs?'+new URLSearchParams({page:String(page),outcome,correlation}))})
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2"><input type="search" aria-label={t('correlation_id')} placeholder={t('correlation_id')}
      value={correlation} maxLength={36} onChange={e=>{setCorrelation(e.target.value);setPage(1)}}/>
      <select aria-label={t('state')} value={outcome} onChange={e=>{setOutcome(e.target.value);setPage(1)}}>
        <option value="">{t('all_states')}</option><option value="success">{t('run_success')}</option><option value="failure">{t('run_failure')}</option>
      </select></div>
    <ErrorState error={query.error} pending={query.isPending}/>
    {query.data&&<div className="overflow-auto rounded-lg border border-slate-200 bg-white"><table className="w-full">
      <thead><tr>{['accounting_date','target','state','latency_ms','attempt'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
      <tbody>{query.data.data.map(row=><tr key={row.id}><td><Link to={base+'/history/'+row.id}>{new Date(row.created_at*1000).toLocaleString(i18n.language)}</Link></td>
        <td>{specs[row.target]}</td><td>{row.status}</td><td>{row.latency_ms}</td><td>{row.attempt}</td></tr>)}</tbody></table>
      {!query.data.data.length&&<p className="p-4">{t('empty')}</p>}
      <div className="flex justify-end gap-3 p-3"><Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>{t('previous')}</Button>
        <Button variant="outline" disabled={page*20>=(query.data.pagination?.total??0)} onClick={()=>setPage(page+1)}>{t('next')}</Button></div>
    </div>}
  </section>
}
function RunDetail({session}:{session:Session}){
  const {t}=useTranslation()
  const {id}=useParams()
  const navigate=useNavigate()
  const cache=useQueryClient()
  const query=useQuery({queryKey:['integrations','run',id],queryFn:()=>api<Run>('integrations/runs/'+id)})
  const retry=useMutation({
    mutationFn:()=>api<RunResult>('integrations/runs/'+id+'/retry','POST',session.csrf),
    onSuccess:async result=>{await cache.invalidateQueries({queryKey:['integrations']});navigate(base+'/history/'+result.data.id)},
  })
  const row=query.data?.data
  if(!row)return <ErrorState error={query.error} pending={query.isPending}/>
  return <section className={card}><h2 className="font-semibold">{specs[row.target]}</h2>
    <p>HTTP {row.status} · {row.latency_ms} ms · {t('attempt')} {row.attempt}</p>
    <p className="break-all">{t('correlation_id')} <code>{row.correlation_id}</code></p>
    <div className="grid gap-4 md:grid-cols-2"><JsonView title={t('request_json')} value={JSON.parse(row.request_json)}/>
      <JsonView title={t('response_json')} value={JSON.parse(row.response_json)}/></div>
    {row.parent_id&&<Link to={base+'/history/'+row.parent_id}>{t('previous_attempt')}</Link>}
    {row.status>=500&&row.attempt<3&&managers(session)&&<div><Button disabled={retry.isPending} onClick={()=>retry.mutate()}>{t('retry_request')}</Button></div>}
    <ErrorState error={retry.error}/>
  </section>
}
function Documentation(){
  const {t}=useTranslation()
  const query=useQuery({queryKey:['integrations','targets'],queryFn:()=>api<{id:Target;method:string;path:string}[]>('integrations/targets')})
  return <section className={card}><h2 className="text-xl font-semibold">{t('documentation')}</h2>
    <p>{t('integration_help')}</p><a className="underline" href="/api/v1/openapi.json">OpenAPI 3.1 JSON</a>
    <ErrorState error={query.error} pending={query.isPending}/>
    <ul className="divide-y divide-slate-200">{query.data?.data.map(item=><li key={item.id} className="py-3"><code>{item.method} {item.path}</code>
      <p>{t('target_'+item.id)}</p></li>)}</ul>
  </section>
}
