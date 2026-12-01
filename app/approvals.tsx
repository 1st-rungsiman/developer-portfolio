import { useState } from 'react'
import { Link,Route,Routes,useNavigate,useParams,useSearchParams } from 'react-router-dom'
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query'
import { useFieldArray,useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import type { Role,Session } from './api'
import { Button } from './ui'

type Rule = { minimum_minor:number; position:number; role:Role; sla_hours:number }
type RequestType = {id:string;name:string;version:number;rules:Rule[]}
type Task = {revision:number;role:Role;position:number;sla_hours:number;activated_at:number|null;decided_by:Role|null;decided_at:number|null;available:number}
type ApprovalRequest = {id:string;title:string;description:string;type_id:string;amount_minor:number;requester:Role;state:string;
  version:number;revision:number;workflow_version:number|null;tasks:Task[];timeline:{sequence:number;revision:number;actor:Role;action:string;note:string;occurred_at:number}[]}
const formClass='grid max-w-3xl gap-4 rounded-lg border border-slate-200 bg-white p-5'
const approvalRoles = ['admin','manager','staff'] as const
const timestamp = (value:number,locale:string)=>new Date(value*1000).toLocaleString(locale)

function Failure({error,pending}:{error?:Error|null;pending?:boolean}) {
  const {t}=useTranslation()
  return error?<p role="alert" className="rounded-md bg-red-50 p-3 text-red-900">{t(error.message,{defaultValue:t('error')})}</p>:
    pending?<p role="status">{t('loading')}</p>:null
}

export function Approvals({session}:{session:Session}) {
  const {t}=useTranslation()
  return <div className="space-y-5">
    <nav aria-label={t('approvals')} className="flex flex-wrap gap-4 border-b border-slate-200 pb-3 text-sm">
      <Link to="/approvals/requests">{t('all_requests')}</Link><Link to="/approvals/requests?view=mine">{t('my_requests')}</Link>
      {session.role!=='viewer'&&<Link to="/approvals/requests?view=inbox">{t('my_approvals')}</Link>}
      <Link to="/approvals/types">{t('request_types')}</Link>
      {session.role!=='viewer'&&<Link to="/approvals/delegations">{t('approval-delegations')}</Link>}
      {['admin','manager'].includes(session.role)&&<Link to="/approvals/sla">{t('sla_report')}</Link>}
    </nav>
    <Routes>
      <Route index element={<RequestList session={session}/>} />
      <Route path="requests" element={<RequestList session={session}/>} />
      <Route path="requests/new" element={<RequestEditor session={session}/>} />
      <Route path="requests/:id" element={<RequestDetail session={session}/>} />
      <Route path="requests/:id/edit" element={<RequestDetail session={session} edit/>} />
      <Route path="types" element={<Types session={session}/>} />
      <Route path="types/new" element={<WorkflowForm session={session}/>} />
      <Route path="types/:id" element={<TypeDetail session={session}/>} />
      <Route path="delegations" element={<Delegations session={session}/>} />
      <Route path="sla" element={<Sla/>} />
    </Routes>
  </div>
}
function RequestList({session}:{session:Session}) {
  const {t}=useTranslation()
  const [params,setParams]=useSearchParams()
  const view=params.get('view')??'all'
  const q=params.get('q')??''
  const page=Number(params.get('page')??1)
  const query=useQuery({queryKey:['approvals','requests',view,q,page],queryFn:()=>api<ApprovalRequest[]>('approvals/requests?'+new URLSearchParams({view,q,page:String(page)}))})
  const base='/approvals/requests/'
  return <div className="space-y-4">
    <div className="flex flex-wrap justify-between gap-3">
      <input type="search" aria-label={t('search')} value={q} maxLength={100} onChange={e=>setParams({view,q:e.target.value,page:'1'})}/>
      {session.role!=='viewer'&&<Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to={base+'new'}>{t('create')}</Link>}
    </div>
    <Failure error={query.error} pending={query.isPending}/>
    {query.data&&<div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full"><thead><tr>{['memo','requester','state','version'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
        <tbody>{query.data.data.map(row=><tr key={row.id}><td><Link to={base+row.id}>{row.title}</Link></td>
          <td>{t(row.requester)}</td><td>{t(row.state)}</td><td>{row.version}</td></tr>)}</tbody></table>
      {!query.data.data.length&&<p className="p-4">{t('empty')}</p>}
      <div className="flex justify-end gap-3 p-3"><Button variant="outline" disabled={page<=1} onClick={()=>setParams({view,q,page:String(page-1)})}>{t('previous')}</Button>
        <Button variant="outline" disabled={page*20>=(query.data.pagination?.total??0)} onClick={()=>setParams({view,q,page:String(page+1)})}>{t('next')}</Button></div>
    </div>}
  </div>
}
type RequestForm = {title:string;description:string;type_id:string;amount_minor:number}
function RequestEditor({session,row}:{session:Session;row?:ApprovalRequest}) {
  const {t}=useTranslation()
  const navigate=useNavigate()
  const cache=useQueryClient()
  const types=useQuery({queryKey:['approvals','types'],queryFn:()=>api<RequestType[]>('approvals/types')})
  const form=useForm<RequestForm>({defaultValues:{title:row?.title??'',description:row?.description??'',type_id:row?.type_id??'',amount_minor:row?.amount_minor??0}})
  const save=useMutation({
    mutationFn:(data:RequestForm)=>api<{id:string}>('approvals/requests'+(row?'/'+row.id:''),row?'PUT':'POST',session.csrf,{...data,...(row?{version:row.version}:{})}),
    onSuccess:async result=>{await cache.invalidateQueries({queryKey:['approvals']});navigate('/approvals/requests/'+result.data.id)},
  })
  if(session.role==='viewer')return <Failure error={new Error('forbidden')}/>
  return <form className={formClass} onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <label className="grid gap-1">{t('name')}<input required maxLength={150} {...form.register('title')}/></label>
    <label className="grid gap-1">{t('request_types')}<select required {...form.register('type_id')}>
      <option value="">{t('none')}</option>{types.data?.data.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label className="grid gap-1">{t('minor_units')}<input type="number" min="0" max="100000000000" required {...form.register('amount_minor',{valueAsNumber:true})}/></label>
    <label className="grid gap-1">{t('memo')}<textarea required className="rounded-md border p-2" maxLength={1000} {...form.register('description')}/></label>
    <Failure error={types.error??save.error} pending={types.isPending}/>
    <Button disabled={!types.data||save.isPending}>{t('save')}</Button>
  </form>
}
function RequestDetail({session,edit}:{session:Session;edit?:boolean}) {
  const {t,i18n}=useTranslation()
  const {id}=useParams()
  const cache=useQueryClient()
  const [note,setNote]=useState('')
  const [selected,setSelected]=useState<Role>()
  const query=useQuery({queryKey:['approvals','request',id,session.role],queryFn:()=>api<ApprovalRequest>('approvals/requests/'+id)})
  const row=query.data?.data
  const tasks=row?.tasks.filter(task=>task.available)??[]
  const current=tasks.find(task=>task.role===selected)??tasks[0]
  const command=useMutation({
    mutationFn:(action:string)=>api('approvals/requests/'+id+'/'+action,'POST',session.csrf,{
      version:row?.version,note,...(['approve','reject','return'].includes(action)?{task_role:current?.role}:{}),
    }),
    onSuccess:async()=>{setNote('');await cache.invalidateQueries({queryKey:['approvals']})},
  })
  if(!row)return <Failure error={query.error} pending={query.isPending}/>
  const canEdit=row.requester===session.role&&['draft','returned'].includes(row.state)
  if(edit&&canEdit)return <RequestEditor row={row} session={session}/>
  return <div className="space-y-4">
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-semibold">{row.title}</h2><p className="whitespace-pre-wrap">{row.description}</p>
      <p>{t(row.state)} · {t(row.requester)} · {new Intl.NumberFormat(i18n.language,{style:'currency',currency:'THB'}).format(row.amount_minor/100)}</p>
      {row.workflow_version!==null&&<p>{t('workflow_version')} {row.workflow_version} · {t('revision')} {row.revision}</p>}
      {(row.requester===session.role||current)&&<label className="grid gap-1">{t('decision_note')}
        <textarea className="rounded-md border p-2" value={note} maxLength={1000} onChange={e=>setNote(e.target.value)} /></label>}
      <div className="flex flex-wrap gap-3">
        {canEdit&&<><Link className="self-center" to="edit">{t('edit')}</Link>
          <Button disabled={command.isPending} onClick={()=>command.mutate('submit')}>{t(row.state==='returned'?'resubmit':'submit')}</Button></>}
        {row.requester===session.role&&['draft','submitted','returned'].includes(row.state)&&
          <Button variant="outline" disabled={command.isPending} onClick={()=>command.mutate('cancel')}>{t('cancel')}</Button>}
        {tasks.length>1&&<select aria-label={t('role')} value={current?.role} onChange={e=>setSelected(e.target.value as Role)}>
          {tasks.map(task=><option key={task.role} value={task.role}>{t(task.role)}</option>)}</select>}
        {current&&['approve','reject','return'].map(action=><Button key={action} variant={action==='approve'?'default':'outline'}
          disabled={command.isPending||(action!=='approve'&&!note.trim())} onClick={()=>command.mutate(action)}>{t(action)}</Button>)}
      </div>
      <Failure error={command.error}/>
      {command.isSuccess&&<p role="status">{t('saved')}</p>}
    </section>
    <section className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <h3 className="p-4 font-semibold">{t('approval_matrix')}</h3>
      <table className="w-full"><thead><tr>{['revision','position','role','activated_at','decided_by'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
        <tbody>{row.tasks.map(task=><tr key={task.revision+task.role}><td>{task.revision}</td><td>{task.position}</td><td>{t(task.role)}</td>
          <td>{task.activated_at?timestamp(task.activated_at,i18n.language):'–'}</td><td>{task.decided_by?t(task.decided_by):'–'}</td></tr>)}</tbody>
      </table>
    </section>
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h3 className="mb-3 font-semibold">{t('timeline')}</h3>
      {!row.timeline.length&&<p>{t('empty')}</p>}
      <ol className="space-y-3">{row.timeline.map(entry=><li key={entry.sequence} className="border-l-2 border-slate-200 pl-3">
        <strong>{t(entry.action)}</strong> · {t(entry.actor)} · {timestamp(entry.occurred_at,i18n.language)}
        {entry.note&&<p className="whitespace-pre-wrap">{entry.note}</p>}
      </li>)}</ol>
    </section>
  </div>
}
function Types({session}:{session:Session}) {
  const {t}=useTranslation()
  const query=useQuery({queryKey:['approvals','types'],queryFn:()=>api<RequestType[]>('approvals/types')})
  return <div className="space-y-4">
    {session.role==='admin'&&<Link className="inline-block rounded-md bg-slate-900 px-4 py-2 text-white" to="new">{t('create')}</Link>}
    <Failure error={query.error} pending={query.isPending}/>
    <ul className="space-y-2">{query.data?.data.map(type=><li className="rounded-lg border border-slate-200 bg-white p-4" key={type.id}>
      <Link to={type.id}>{type.name}</Link> · {t('version')} {type.version}</li>)}</ul>
  </div>
}
function TypeDetail({session}:{session:Session}) {
  const {id}=useParams()
  const query=useQuery({queryKey:['approvals','types',id],queryFn:()=>api<RequestType>('approvals/types/'+id)})
  if(!query.data)return <Failure error={query.error} pending={query.isPending}/>
  return <WorkflowForm key={query.data.data.id+'-'+query.data.data.version} session={session} type={query.data.data}/>
}
function WorkflowForm({session,type}:{session:Session;type?:RequestType}) {
  const {t}=useTranslation()
  const cache=useQueryClient()
  const navigate=useNavigate()
  const form=useForm<{name:string;rules:Rule[]}>({defaultValues:{
    name:type?.name??'',rules:type?.rules??[{minimum_minor:0,position:1,role:'manager',sla_hours:24}],
  }})
  const {fields,append,remove}=useFieldArray({control:form.control,name:'rules'})
  const save=useMutation({
    mutationFn:(data:{name:string;rules:Rule[]})=>api<{id:string}>('approvals/types'+(type?'/'+type.id:''),type?'PUT':'POST',
      session.csrf,{...data,...(type?{version:type.version}:{})}),
    onSuccess:async result=>{await cache.invalidateQueries({queryKey:['approvals','types']});navigate('/approvals/types/'+result.data.id)},
  })
  const canEdit=session.role==='admin'
  if(!canEdit&&!type)return <Failure error={new Error('forbidden')}/>
  return <form className={formClass} onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <label className="grid gap-1">{t('name')}<input required disabled={!canEdit} maxLength={100} {...form.register('name')}/></label>
    <h2 className="text-lg font-semibold">{t('approval_matrix')}</h2>
    <p className="text-sm text-slate-600">{t('matrix_help')}</p>
    {fields.map((field,index)=><fieldset key={field.id} className="grid gap-2 rounded-md border border-slate-200 p-3 sm:grid-cols-2">
      <legend className="px-2">{t('rule')} {index+1}</legend>
      <label className="grid gap-1">{t('minimum_minor')}<input disabled={!canEdit} type="number" min="0" max="100000000000" required
        {...form.register(`rules.${index}.minimum_minor`,{valueAsNumber:true})}/></label>
      <label className="grid gap-1">{t('position')}<input disabled={!canEdit} type="number" min="1" max="3" required
        {...form.register(`rules.${index}.position`,{valueAsNumber:true})}/></label>
      <label className="grid gap-1">{t('role')}<select disabled={!canEdit} {...form.register(`rules.${index}.role`)}>
        {approvalRoles.map(role=><option key={role} value={role}>{t(role)}</option>)}</select></label>
      <label className="grid gap-1">{t('sla_hours')}<input disabled={!canEdit} type="number" min="1" max="720" required
        {...form.register(`rules.${index}.sla_hours`,{valueAsNumber:true})}/></label>
      {canEdit&&<Button type="button" variant="outline" disabled={fields.length<=1} onClick={()=>remove(index)}>{t('delete')}</Button>}
    </fieldset>)}
    {canEdit&&<div className="flex gap-3"><Button type="button" variant="outline" disabled={fields.length>=15}
      onClick={()=>append({minimum_minor:0,position:1,role:'admin',sla_hours:24})}>{t('add_rule')}</Button>
      <Button disabled={save.isPending}>{t('save')}</Button></div>}
    <Failure error={save.error}/>
  </form>
}
function Delegations({session}:{session:Session}) {
  const {t,i18n}=useTranslation()
  const cache=useQueryClient()
  const key=['approvals','delegations',session.role]
  const query=useQuery({queryKey:key,queryFn:()=>api<{role:Role;delegate:Role;expires_at:number}[]>('approvals/delegations'),enabled:session.role!=='viewer'})
  const form=useForm<{delegate:Role;hours:number}>({defaultValues:{hours:24}})
  const mutation=useMutation({
    mutationFn:(data?:{delegate:Role;hours:number})=>api('approvals/delegations',data?'PUT':'DELETE',session.csrf,data),
    onSuccess:async()=>{await cache.invalidateQueries({queryKey:['approvals']})},
  })
  if(session.role==='viewer')return <Failure error={new Error('forbidden')}/>
  return <div className="space-y-4">
    <form className={formClass} onSubmit={form.handleSubmit(data=>mutation.mutate(data))}>
      <label className="grid gap-1">{t('delegate')}<select {...form.register('delegate')}>
        {approvalRoles.filter(role=>role!==session.role).map(role=><option key={role} value={role}>{t(role)}</option>)}</select></label>
      <label className="grid gap-1">{t('duration_hours')}<input type="number" min="1" max="168" required {...form.register('hours',{valueAsNumber:true})}/></label>
      <Button disabled={mutation.isPending}>{t('save')}</Button>
    </form>
    <Failure error={query.error??mutation.error} pending={query.isPending}/>
    {query.data?.data.map(entry=><div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4" key={entry.role}>
      {t(entry.role)} → {t(entry.delegate)} · {timestamp(entry.expires_at,i18n.language)}
      {entry.role===session.role&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>mutation.mutate(undefined)}>{t('delete')}</Button>}
    </div>)}
  </div>
}
function Sla() {
  const {t}=useTranslation()
  const query=useQuery({queryKey:['approvals','sla'],queryFn:()=>api<{role:Role;total:number;overdue:number;average_seconds:number|null}[]>('approvals/report')})
  if(!query.data)return <Failure error={query.error} pending={query.isPending}/>
  return <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
    <table className="w-full"><thead><tr>{['role','total_tasks','overdue','average_hours'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
      <tbody>{query.data.data.map(row=><tr key={row.role}><td>{t(row.role)}</td><td>{row.total}</td><td>{row.overdue}</td>
        <td>{row.average_seconds===null?'–':(row.average_seconds/3600).toFixed(2)}</td></tr>)}</tbody></table>
    {!query.data.data.length&&<p className="p-4">{t('empty')}</p>}
  </div>
}
