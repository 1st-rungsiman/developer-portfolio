import { useState } from 'react'
import { Link,Routes,Route,useNavigate,useParams } from 'react-router-dom'
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import type { Role,Session } from './api'
import { Button } from './ui'

const kinds=['incident','service_request','bug'] as const
const states=['open','in_progress','resolved','closed'] as const
type TicketForm={title:string;description:string;kind:typeof kinds[number];impact:number;urgency:number}
type Ticket=TicketForm & {id:string;state:typeof states[number];priority:number;requester:Role;assignee_id:string|null;
  version:number;root_cause:string|null;resolution:string|null;due_at:number;resolved_at:number|null;reopen_count:number;
  history?:{sequence:number;state:string;resolution:string|null;root_cause:string|null;changed_at:number}[]}
type Member={id:string;name:string;role:Role}
type Comment={id:string;author:Role;body:string;private:number;created_at:number}
type Article={id:string;title:string;body:string;version:number}
type Policy={priority:number;resolution_hours:number;version:number}
const isLead=(session:Session)=>session.role==='admin'||session.role==='manager'
const card='space-y-4 rounded-lg border border-slate-200 bg-white p-5'
const textarea='min-h-24 rounded-md border border-slate-300 px-3 py-2'
const time=(value:number,locale:string)=>new Date(value*1000).toLocaleString(locale)

function Status({error,pending}:{error?:Error|null;pending?:boolean}){
  const {t}=useTranslation()
  return error?<p role="alert" className="rounded-md bg-red-50 p-3 text-red-900">{t(error.message,{defaultValue:t('error')})}</p>:
    pending?<p role="status">{t('loading')}</p>:null
}
export function Desk({session}:{session:Session}){
  const {t}=useTranslation()
  return <div className="space-y-5">
    <nav aria-label={t('desk')} className="flex flex-wrap gap-4 border-b border-slate-200 pb-3 text-sm">
      {['tickets','kanban','articles','policies','reports'].map(path=><Link key={path} to={'/desk/'+path}>{t(path)}</Link>)}
    </nav>
    <Routes>
      <Route index element={<TicketList session={session}/>}/>
      <Route path="tickets" element={<TicketList session={session}/>}/>
      <Route path="kanban" element={<TicketList session={session} board/>}/>
      <Route path="tickets/new" element={<TicketEditor session={session}/>}/>
      <Route path="tickets/:id" element={<TicketDetail session={session}/>}/>
      <Route path="tickets/:id/edit" element={<TicketDetail session={session} edit/>}/>
      <Route path="articles" element={<Articles session={session}/>}/>
      <Route path="articles/new" element={<ArticleEditor session={session}/>}/>
      <Route path="articles/:id" element={<ArticleDetail session={session}/>}/>
      <Route path="articles/:id/edit" element={<ArticleDetail session={session} edit/>}/>
      <Route path="policies" element={<Policies session={session}/>}/>
      <Route path="reports" element={<DeskReport/>}/>
    </Routes>
  </div>
}
function TicketList({session,board}:{session:Session;board?:boolean}){
  const {t,i18n}=useTranslation()
  const [q,setQ]=useState('')
  const [state,setState]=useState('')
  const [kind,setKind]=useState('')
  const [page,setPage]=useState(1)
  const [sort,setSort]=useState('asc')
  const query=useQuery({queryKey:['desk','tickets',q,state,kind,page,sort,Boolean(board)],queryFn:async()=>{
    const params=new URLSearchParams({q,state,kind,page:String(page),sort,pageSize:board?'50':'20'})
    const response=await api<Ticket[]>('desk/tickets?'+params)
    if(board&&(response.pagination?.total??0)>50){
      params.set('page','2')
      response.data.push(...(await api<Ticket[]>('desk/tickets?'+params)).data)
    }
    return response
  }})
  return <section className="space-y-4">
    <div className="flex flex-wrap gap-3">
      <input type="search" aria-label={t('search')} placeholder={t('search')} maxLength={100} value={q} onChange={e=>{setQ(e.target.value);setPage(1)}}/>
      <select aria-label={t('ticket_kind')} value={kind} onChange={e=>{setKind(e.target.value);setPage(1)}}><option value="">{t('all_types')}</option>
        {kinds.map(value=><option key={value} value={value}>{t(value)}</option>)}</select>
      {!board&&<select aria-label={t('state')} value={state} onChange={e=>{setState(e.target.value);setPage(1)}}><option value="">{t('all_states')}</option>
        {states.map(value=><option key={value} value={value}>{t(value)}</option>)}</select>}
      {session.role!=='viewer'&&<Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to="/desk/tickets/new">{t('create')}</Link>}
    </div>
    <Status error={query.error} pending={query.isPending}/>
    {query.data&&(board?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {states.map(status=><section key={status} className="rounded-lg bg-slate-100 p-3">
        <h2 className="mb-3 font-semibold">{t(status)}</h2><ul className="space-y-2">
          {query.data.data.filter(ticket=>ticket.state===status).map(ticket=><li key={ticket.id} className="rounded-md border border-slate-200 bg-white p-3">
            <Link to={'/desk/tickets/'+ticket.id}>{ticket.title}</Link><p className="text-sm text-slate-600">{t(ticket.kind)} · P{ticket.priority}</p>
          </li>)}
        </ul>
        {!query.data.data.some(ticket=>ticket.state===status)&&<p>{t('empty')}</p>}
      </section>)}
    </div>:<div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full"><thead><tr><th scope="col">{t('name')}</th><th scope="col">{t('ticket_kind')}</th>
        <th scope="col"><button onClick={()=>{setSort(sort==='asc'?'desc':'asc');setPage(1)}}>{t('priority')} {sort==='asc'?'↑':'↓'}</button></th>
        <th scope="col">{t('state')}</th><th scope="col">{t('due_at')}</th></tr></thead>
        <tbody>{query.data.data.map(ticket=><tr key={ticket.id}><td><Link to={'/desk/tickets/'+ticket.id}>{ticket.title}</Link></td>
          <td>{t(ticket.kind)}</td><td>P{ticket.priority}</td><td>{t(ticket.state)}</td><td>{time(ticket.due_at,i18n.language)}</td></tr>)}</tbody>
      </table>
      {!query.data.data.length&&<p className="p-4">{t('empty')}</p>}
      <div className="flex justify-end gap-2 p-3"><Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>{t('previous')}</Button>
        <Button variant="outline" disabled={page*20>=(query.data.pagination?.total??0)} onClick={()=>setPage(page+1)}>{t('next')}</Button></div>
    </div>)}
  </section>
}
function TicketEditor({session,row}:{session:Session;row?:Ticket}){
  const {t}=useTranslation()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const form=useForm<TicketForm>({defaultValues:{title:row?.title??'',description:row?.description??'',kind:row?.kind??'incident',
    impact:row?.impact??2,urgency:row?.urgency??2}})
  const save=useMutation({
    mutationFn:(data:TicketForm)=>api<{id:string}>('desk/tickets'+(row?'/'+row.id:''),row?'PUT':'POST',session.csrf,{...data,...(row?{version:row.version}:{})}),
    onSuccess:async result=>{await cache.invalidateQueries({queryKey:['desk']});navigate('/desk/tickets/'+result.data.id)},
  })
  if(session.role==='viewer')return <Status error={new Error('forbidden')}/>
  return <form className={card+' max-w-2xl'} onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <label className="grid gap-1">{t('name')}<input required maxLength={150} {...form.register('title')}/></label>
    <label className="grid gap-1">{t('ticket_kind')}<select {...form.register('kind')}>{kinds.map(item=><option key={item} value={item}>{t(item)}</option>)}</select></label>
    <div className="grid gap-2 sm:grid-cols-2">{(['impact','urgency'] as const).map(field=><label className="grid gap-1" key={field}>{t(field)}
      <select {...form.register(field,{valueAsNumber:true})}>
        {['low','medium','high'].map((level,index)=><option key={level} value={index+1}>{t(level)}</option>)}
      </select></label>)}</div>
    <label className="grid gap-1">{t('memo')}<textarea required maxLength={4000} className={textarea} {...form.register('description')}/></label>
    <Status error={save.error}/><Button disabled={save.isPending}>{t('save')}</Button>
  </form>
}
function useMembers(){
  return useQuery({queryKey:['desk','members'],queryFn:async()=>{
    const first=await api<Member[]>('members?pageSize=50')
    if((first.pagination?.total??0)<=50)return first.data
    return [...first.data,...(await api<Member[]>('members?pageSize=50&page=2')).data]
  }})
}
function TicketDetail({session,edit}:{session:Session;edit?:boolean}){
  const {t,i18n}=useTranslation()
  const {id}=useParams()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const query=useQuery({queryKey:['desk','ticket',id],queryFn:()=>api<Ticket>('desk/tickets/'+id)})
  const people=useMembers()
  const row=query.data?.data
  const [resolution,setResolution]=useState('')
  const [rootCause,setRootCause]=useState('')
  const command=useMutation({
    mutationFn:({action,assignee}:{action:string;assignee?:string})=>{
      if(action==='delete')return api(`desk/tickets/${id}?version=${row?.version}`,'DELETE',session.csrf)
      if(action==='assignment')return api(`desk/tickets/${id}/assignment`,'PUT',session.csrf,{version:row?.version,assignee_id:assignee||null})
      return api(`desk/tickets/${id}/${action}`,'POST',session.csrf,{version:row?.version,...(action==='resolve'?{resolution,root_cause:rootCause||undefined}:{})})
    },
    onSuccess:async(_,input)=>{await cache.invalidateQueries({queryKey:['desk']});if(input.action==='delete')navigate('/desk/tickets')},
  })
  if(!row)return <Status error={query.error} pending={query.isPending}/>
  const assigned=people.data?.find(person=>person.id===row.assignee_id)
  const canEdit=isLead(session)||row.requester===session.role||assigned?.role===session.role
  const active=row.state==='open'||row.state==='in_progress'
  if(edit&&active&&canEdit)return <TicketEditor session={session} row={row}/>
  const allowed={open:['start'],in_progress:['resolve'],resolved:['close','reopen'],closed:['reopen']}[row.state]
  return <div className="space-y-4">
    <section className={card}>
      <h2 className="text-xl font-semibold">{row.title}</h2>
      <p className="whitespace-pre-wrap">{row.description}</p>
      <p>{t(row.kind)} · P{row.priority} · {t(row.state)} · {t('due_at')} {time(row.due_at,i18n.language)}</p>
      <p>{t('assigned_to')} · {assigned?.name??t('none')}</p>
      {isLead(session)&&active&&<label className="grid gap-1">{t('assignment')} <select disabled={!people.data||command.isPending}
        value={row.assignee_id??''} onChange={e=>command.mutate({action:'assignment',assignee:e.target.value})}>
        <option value="">{t('none')}</option>{people.data?.filter(user=>user.role!=='viewer').map(user=><option key={user.id} value={user.id}>{user.name}</option>)}</select></label>}
      {row.resolution&&<p><strong>{t('resolution')}</strong> {row.resolution}</p>}
      {row.root_cause&&<p><strong>{t('root_cause')}</strong> {row.root_cause}</p>}
      {canEdit&&row.state==='in_progress'&&<>
        {row.kind!=='service_request'&&<label className="grid gap-1">{t('root_cause')}<textarea className={textarea} maxLength={4000} value={rootCause} onChange={e=>setRootCause(e.target.value)}/></label>}
        <label className="grid gap-1">{t('resolution')}<textarea className={textarea} maxLength={4000} value={resolution} onChange={e=>setResolution(e.target.value)}/></label>
      </>}
      <div className="flex flex-wrap gap-2">
        {canEdit&&active&&<Link className="self-center px-2" to="edit">{t('edit')}</Link>}
        {canEdit&&allowed.map(action=><Button key={action} disabled={command.isPending||
          (action==='resolve'&&(!resolution.trim()||(row.kind!=='service_request'&&!rootCause.trim())))}
          onClick={()=>command.mutate({action})}>{t(action)}</Button>)}
        {isLead(session)&&['open','closed'].includes(row.state)&&<Button variant="outline" disabled={command.isPending}
          onClick={()=>{if(window.confirm(t('confirmDelete')))command.mutate({action:'delete'})}}>{t('delete')}</Button>}
      </div>
      <Status error={command.error??people.error}/>
      {command.isSuccess&&<p role="status">{t('saved')}</p>}
    </section>
    <Comments session={session} id={row.id} internal={isLead(session)||assigned?.role===session.role}/>
    <section className={card}><h3 className="font-semibold">{t('timeline')}</h3>
      {row.history?.length?<ol className="space-y-2">{row.history.map(entry=><li key={entry.sequence}>
        {t(entry.state)} · {time(entry.changed_at,i18n.language)}
        {entry.resolution&&<p>{t('resolution')} · {entry.resolution}</p>}
        {entry.root_cause&&<p>{t('root_cause')} · {entry.root_cause}</p>}
      </li>)}</ol>:<p>{t('empty')}</p>}
    </section>
  </div>
}
function Comments({session,id,internal}:{session:Session;id:string;internal:boolean}){
  const {t,i18n}=useTranslation()
  const cache=useQueryClient()
  const key=['desk','comments',id,session.role]
  const path='desk/tickets/'+id+'/comments'
  const query=useQuery({queryKey:key,queryFn:()=>api<Comment[]>(path)})
  const form=useForm<{body:string;private:boolean}>({defaultValues:{body:'',private:false}})
  const send=useMutation({
    mutationFn:(data:{body:string;private:boolean})=>api(path,'POST',session.csrf,data),
    onSuccess:async()=>{form.reset();await cache.invalidateQueries({queryKey:key})},
  })
  return <section className={card}><h3 className="font-semibold">{t('comments')}</h3>
    <Status error={query.error??send.error} pending={query.isPending}/>
    {query.data?.data.length?<ol className="space-y-3">{query.data.data.map(row=><li key={row.id} className="border-l-2 border-slate-200 pl-3">
      <p className="text-sm text-slate-600">{t(row.author)} · {time(row.created_at,i18n.language)} {row.private?' · '+t('internal_note'):''}</p>
      <p className="whitespace-pre-wrap">{row.body}</p></li>)}</ol>:query.data&&<p>{t('empty')}</p>}
    {session.role!=='viewer'&&<form className="space-y-3" onSubmit={form.handleSubmit(data=>send.mutate(data))}>
      <label className="grid gap-1">{t('comment')}<textarea className={textarea} maxLength={4000} required {...form.register('body')}/></label>
      {internal&&<label className="inline-flex items-center gap-2"><input type="checkbox" {...form.register('private')}/>{t('internal_note')}</label>}
      <div><Button disabled={send.isPending}>{t('save')}</Button></div>
    </form>}
  </section>
}
function Articles({session}:{session:Session}){
  const {t}=useTranslation()
  const [q,setQ]=useState('')
  const query=useQuery({queryKey:['desk','articles',q],queryFn:()=>api<Article[]>('desk/articles?'+new URLSearchParams({q}))})
  return <div className="space-y-3"><div className="flex flex-wrap justify-between gap-3">
    <input type="search" aria-label={t('search')} placeholder={t('search')} value={q} maxLength={100} onChange={e=>setQ(e.target.value)}/>
    {isLead(session)&&<Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to="new">{t('create')}</Link>}</div>
    <Status error={query.error} pending={query.isPending}/>
    {query.data?.data.map(row=><div className={card} key={row.id}><Link to={row.id}>{row.title}</Link></div>)}
    {query.data&&!query.data.data.length&&<p>{t('empty')}</p>}
  </div>
}
function ArticleDetail({session,edit}:{session:Session;edit?:boolean}){
  const {t}=useTranslation()
  const {id}=useParams()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const query=useQuery({queryKey:['desk','article',id],queryFn:()=>api<Article>('desk/articles/'+id)})
  const row=query.data?.data
  const remove=useMutation({
    mutationFn:()=>api(`desk/articles/${id}?version=${row?.version}`,'DELETE',session.csrf),
    onSuccess:async()=>{await cache.invalidateQueries({queryKey:['desk','articles']});navigate('/desk/articles')},
  })
  if(!row)return <Status error={query.error} pending={query.isPending}/>
  if(edit&&isLead(session))return <ArticleEditor session={session} row={row}/>
  return <article className={card}><h2 className="text-xl font-semibold">{row.title}</h2><p className="whitespace-pre-wrap">{row.body}</p>
    {isLead(session)&&<div className="flex gap-3"><Link to="edit">{t('edit')}</Link><Button variant="outline" disabled={remove.isPending}
      onClick={()=>{if(window.confirm(t('confirmDelete')))remove.mutate()}}>{t('delete')}</Button></div>}
    <Status error={remove.error}/></article>
}
function ArticleEditor({session,row}:{session:Session;row?:Article}){
  const {t}=useTranslation()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const form=useForm<{title:string;body:string}>({defaultValues:{title:row?.title??'',body:row?.body??''}})
  const save=useMutation({
    mutationFn:(data:{title:string;body:string})=>api<{id:string}>('desk/articles'+(row?'/'+row.id:''),row?'PUT':'POST',session.csrf,
      {...data,...(row?{version:row.version}:{})}),
    onSuccess:async result=>{await cache.invalidateQueries({queryKey:['desk']});navigate('/desk/articles/'+result.data.id)},
  })
  if(!isLead(session))return <Status error={new Error('forbidden')}/>
  return <form className={card} onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <label className="grid gap-1">{t('name')}<input maxLength={150} required {...form.register('title')}/></label>
    <label className="grid gap-1">{t('article_body')}<textarea maxLength={4000} className={textarea} required {...form.register('body')}/></label>
    <Status error={save.error}/><Button disabled={save.isPending}>{t('save')}</Button>
  </form>
}
function Policies({session}:{session:Session}){
  const {t}=useTranslation()
  const query=useQuery({queryKey:['desk','policies'],queryFn:()=>api<Policy[]>('desk/policies')})
  return <section className="space-y-3"><h2 className="font-semibold">{t('priority_matrix')}</h2>
    <p>{t('priority_help')}</p><Status error={query.error} pending={query.isPending}/>
    {query.data?.data.map(row=><PolicyForm key={row.priority+'-'+row.version} row={row} session={session}/>)}
  </section>
}
function PolicyForm({row,session}:{row:Policy;session:Session}){
  const {t}=useTranslation()
  const cache=useQueryClient()
  const form=useForm<{resolution_hours:number}>({defaultValues:{resolution_hours:row.resolution_hours}})
  const save=useMutation({
    mutationFn:(data:{resolution_hours:number})=>api('desk/policies/'+row.priority,'PUT',session.csrf,{...data,version:row.version}),
    onSuccess:()=>cache.invalidateQueries({queryKey:['desk','policies']}),
  })
  return <form className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4" onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <strong className="self-center">P{row.priority}</strong><label className="grid gap-1">{t('resolution_hours')}
      <input type="number" min="1" max="720" required disabled={session.role!=='admin'} {...form.register('resolution_hours',{valueAsNumber:true})}/></label>
    {session.role==='admin'&&<Button disabled={save.isPending}>{t('save')}</Button>}<Status error={save.error}/>
  </form>
}
function DeskReport(){
  const {t}=useTranslation()
  const query=useQuery({queryKey:['desk','report'],queryFn:()=>api<{kind:string;state:string;total:number;overdue:number;average_seconds:number|null;reopened:number}[]>('desk/report')})
  if(!query.data)return <Status error={query.error} pending={query.isPending}/>
  return <div className="overflow-auto rounded-lg border border-slate-200 bg-white"><table className="w-full">
    <thead><tr>{['ticket_kind','state','tickets','overdue','average_hours','reopened'].map(key=><th key={key} scope="col">{t(key)}</th>)}</tr></thead>
    <tbody>{query.data.data.map(row=><tr key={row.kind+row.state}><td>{t(row.kind)}</td><td>{t(row.state)}</td><td>{row.total}</td>
      <td>{row.overdue}</td><td>{row.average_seconds===null?'–':(row.average_seconds/3600).toFixed(2)}</td><td>{row.reopened}</td></tr>)}</tbody>
  </table>{!query.data.data.length&&<p className="p-4">{t('empty')}</p>}</div>
}
