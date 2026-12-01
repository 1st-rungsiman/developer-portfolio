import { lazy, Suspense, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { Bell, CircleUserRound, Menu } from 'lucide-react'
import { api } from './api'
import type { Role, Session } from './api'
import { Button } from './ui'
import './i18n'
import './style.css'

const Finance = lazy(() => import('./finance').then(module => ({ default: module.Finance })))
const Inventory = lazy(() => import('./inventory').then(module => ({ default: module.Inventory })))
const Approvals = lazy(() => import('./approvals').then(module => ({ default: module.Approvals })))
const Desk = lazy(() => import('./desk').then(module => ({ default: module.Desk })))
const Integrations = lazy(() => import('./integrations').then(module => ({ default: module.Integrations })))

const groups = ['departments', 'members', 'master-data'] as const
const roles = ['admin','manager','staff','viewer'] as const
type Group = typeof groups[number] | 'finance/accounts' | 'finance/categories' | 'inventory/categories' | 'inventory/suppliers' | 'inventory/warehouses'
type Row = { id: string; name: string; version: number; role?: Role; department_id?: string | null }
type Notice = { id: string; message_key: string; read_at: number | null }
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } })
const column = createColumnHelper<Row>()

function Failure({ error, retry }: { error: Error; retry?: () => void }) {
  const { t } = useTranslation()
  return <div role="alert" className="rounded-md bg-red-50 p-4 text-red-900">
    {t(error.message, { defaultValue: t('error') })} {retry && <Button variant="outline" onClick={retry}>{t('retry')}</Button>}
  </div>
}

function App() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const [nav, setNav] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const [status, setStatus] = useState('')
  const query = useQuery({ queryKey: ['session'], queryFn: () => api<Session>('session', 'POST') })
  const session = query.data?.data
  const mutation = useMutation({
    mutationFn: ({ path, role }: { path: string; role?: Role }) =>
      api(path, role ? 'PUT' : 'POST', session?.csrf, role ? { role } : undefined),
    onSuccess: async (result, { role }) => {
      if (role) client.setQueryData(['session'],result)
      await client.invalidateQueries()
      setStatus('saved')
    },
  })
  const section = location.pathname.split('/')[1] || 'dashboard'
  if (query.isPending) return <p role="status" className="p-8">{t('loading')}</p>
  if (query.error) return <Failure error={query.error} retry={() => void query.refetch()} />
  if (!session) return null
  return <div className="min-h-screen">
    <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 md:px-8">
      <div className="flex items-center gap-3">
        <Button aria-label={t('navigation')} aria-expanded={nav} variant="outline" onClick={() => setNav(!nav)}><Menu size={18} /></Button>
        <Link to="/"><strong>Enterprise Suite</strong></Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm">{t('role')} <select value={session.role} disabled={mutation.isPending}
          onChange={e => mutation.mutate({ path: 'session/role', role: e.target.value as Role })}>
          {roles.map(role => <option key={role} value={role}>{t(role)}</option>)}</select></label>
        <Link to="/notifications" aria-label={t('notifications')}><Bell size={19} /></Link>
        <Link to="/profile" aria-label={t('profile')}><CircleUserRound size={20} /></Link>
        <Button variant="outline" onClick={() => void i18n.changeLanguage(i18n.language === 'th' ? 'en' : 'th')}>TH / EN</Button>
      </div>
    </header>
    <div className="flex min-h-[85vh] flex-col md:flex-row">
      <aside className={(nav ? 'block' : 'hidden') + ' w-full border-b border-slate-200 bg-white p-4 md:w-56 md:shrink-0 md:border-r'}>
        <nav aria-label={t('navigation')} className="flex flex-col gap-1">
          {['dashboard','finance','inventory','approvals','desk','integrations',...groups,'notifications',...(session.role === 'admin' || session.role === 'manager' ? ['audit'] : [])].map(item =>
            <NavLink key={item} end={item === 'dashboard'} to={item === 'dashboard' ? '/' : '/' + item}
              className={({ isActive }) => 'rounded-md px-3 py-2 text-sm ' + (isActive ? 'bg-slate-100 font-semibold' : '')}>{t(item)}</NavLink>)}
          <a className="px-3 py-2 text-sm" href="/">{t('portfolio')} ↗</a>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <nav aria-label={t('demo')} className="mb-3 text-sm text-slate-600"><Link to="/">{t('demo')}</Link> / {t(section)}</nav>
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">{t(section)}</h1>
        {mutation.error && <Failure error={mutation.error} />}
        {status && <p role="status" className="mb-3 text-green-800">{t(status)}</p>}
        <Suspense fallback={<p role="status">{t('loading')}</p>}><Routes>
          <Route index element={<><Dashboard />{session.role === 'admin' && <Button variant="outline" className="mt-6"
            disabled={mutation.isPending} onClick={() => { if (window.confirm(t('confirmReset'))) mutation.mutate({ path: 'session/reset' }) }}>
            {t('reset')}</Button>}</>} />
          {groups.map(group => <Route key={group} path={group}>
            <Route index element={<Records key={group} group={group} session={session} />} />
            <Route path="new" element={<Editor key={group} group={group} session={session} create />} />
            <Route path=":id" element={<Editor key={group} group={group} session={session} />} />
            <Route path=":id/edit" element={<Editor key={group} group={group} session={session} edit />} />
          </Route>)}
          <Route path="finance/*" element={<Finance session={session}
            accounts={<Directory group="finance/accounts" session={session} />}
            categories={<Directory group="finance/categories" session={session} />} />} />
          <Route path="inventory/*" element={<Inventory session={session} directories={{
            categories:<Directory group="inventory/categories" session={session} />,
            suppliers:<Directory group="inventory/suppliers" session={session} />,
            warehouses:<Directory group="inventory/warehouses" session={session} />,
          }} />} />
          <Route path="approvals/*" element={<Approvals session={session} />} />
          <Route path="desk/*" element={<Desk session={session} />} />
          <Route path="integrations/*" element={<Integrations session={session} />} />
          <Route path="profile" element={<Profile session={session} />} />
          <Route path="notifications" element={<Notifications session={session} />} />
          <Route path="audit" element={session.role === 'admin' || session.role === 'manager' ? <Audit /> : <Navigate to="/" replace />} />
          <Route path="*" element={<p>{t('not_found')}</p>} />
        </Routes></Suspense>
      </main>
    </div>
  </div>
}

function Directory({ group,session }: { group: Group; session: Session }) {
  return <Routes>
    <Route index element={<Records key={group} group={group} session={session} />} />
    <Route path="new" element={<Editor group={group} session={session} create />} />
    <Route path=":id" element={<Editor group={group} session={session} />} />
    <Route path=":id/edit" element={<Editor group={group} session={session} edit />} />
  </Routes>
}

function Dashboard() {
  const { t } = useTranslation()
  return <div className="grid gap-4 sm:grid-cols-3">{groups.map(group => <Metric group={group} key={group} />)}
    <p className="text-sm text-slate-600">{t('welcome')}</p>
  </div>
}
function Metric({ group }: { group: Group }) {
  const { t } = useTranslation()
  const query = useQuery({ queryKey: [group, 'total'], queryFn: () => api<Row[]>(group + '?pageSize=1') })
  return <Link to={'/' + group} className="rounded-lg border border-slate-200 bg-white p-5">
    <span className="block text-sm text-slate-600">{t(group)}</span>
    <strong className="mt-2 block text-2xl">{query.error ? t('error') : query.data?.pagination?.total ?? '…'}</strong>
  </Link>
}
function Records({ group, session }: { group: Group; session: Session }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('asc')
  const [selected, setSelected] = useState<Record<string,Row>>({})
  const query = useQuery({ queryKey: [group,page,search,sort], queryFn: () =>
    api<Row[]>(group + '?' + new URLSearchParams({ page: String(page), q: search, sort })) })
  const remove = useMutation({
    mutationFn: (row: Row) => api(group + '/' + row.id + '?version=' + row.version, 'DELETE', session.csrf),
    onSuccess: () => client.invalidateQueries({ queryKey: [group] }),
  })
  const bulk = useMutation({
    mutationFn: () => api(group + '/bulk-delete','POST',session.csrf,
      { records:Object.values(selected).map(({id,version})=>({id,version})) }),
    onSuccess: async () => { setSelected({}); await client.invalidateQueries({ queryKey: [group] }) },
  })
  const table = useReactTable({
    data: query.data?.data ?? [],
    columns: [
      ...(session.role === 'admin' ? [column.display({id:'select',header:t('select_record'),cell:({row})=>
        <input type="checkbox" aria-label={t('select_record')+' '+row.original.name}
          checked={Boolean(selected[row.original.id])} onChange={event=>{
            const next={...selected}
            if(event.target.checked)next[row.original.id]=row.original
            else delete next[row.original.id]
            setSelected(next)
          }} disabled={!selected[row.original.id] && Object.keys(selected).length>=20} />,
      })] : []),
      column.accessor('name', { header: () => <button onClick={() => { setSort(sort === 'asc' ? 'desc' : 'asc'); setPage(1) }}>{t('name')} {sort === 'asc' ? '↑' : '↓'}</button> }),
      ...(group === 'members' ? [column.accessor('role', { header: t('role'), cell: info => t(info.getValue() ?? 'none') })] : []),
      column.display({ id: 'actions', header: t('actions'), cell: ({ row }) => <div className="flex gap-3">
        <Link to={row.original.id}>{t('view')}</Link>
        {session.role === 'admin' && <><Link to={row.original.id + '/edit'}>{t('edit')}</Link>
          <button className="text-red-800" disabled={remove.isPending} onClick={() => {
            if (window.confirm(t('confirmDelete'))) remove.mutate(row.original)
          }}>{t('delete')}</button></>}
      </div> }),
    ],
    getCoreRowModel: getCoreRowModel(),
  })
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <input type="search" aria-label={t('search')} placeholder={t('search')} maxLength={100} value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} />
      <div className="flex flex-wrap gap-2">
        <a className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" href={'/api/v1/'+group+'/export.csv'}>{t('export_csv')}</a>
        {session.role === 'admin' && <>
          {Object.keys(selected).length>0 && <Button variant="outline" disabled={bulk.isPending} onClick={()=>{
            if(window.confirm(t('confirm_bulk_delete')))bulk.mutate()
          }}>{t('bulk-delete')} ({Object.keys(selected).length})</Button>}
          <Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to="new">{t('create')}</Link>
        </>}
      </div>
    </div>
    {query.isPending && <p role="status">{t('loading')}</p>}
    {query.error && <Failure error={query.error} retry={() => void query.refetch()} />}
    {(remove.error || bulk.error) && <Failure error={(remove.error || bulk.error)!} />}
    {(remove.isSuccess || bulk.isSuccess) && <p role="status">{t('saved')}</p>}
    {query.data && <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full"><thead>{table.getHeaderGroups().map(header => <tr key={header.id}>{header.headers.map(h =>
        <th key={h.id} scope="col">{flexRender(h.column.columnDef.header,h.getContext())}</th>)}</tr>)}</thead>
        <tbody>{table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell =>
          <td key={cell.id}>{flexRender(cell.column.columnDef.cell,cell.getContext())}</td>)}</tr>)}</tbody>
      </table>
      {!query.data.data.length && <p className="p-4">{t('empty')}</p>}
      <div className="flex items-center justify-end gap-3 p-3">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page-1)}>{t('previous')}</Button>
        <span>{page} / {Math.max(1, Math.ceil((query.data.pagination?.total ?? 0)/10))}</span>
        <Button variant="outline" disabled={page*10 >= (query.data.pagination?.total ?? 0)} onClick={() => setPage(page+1)}>{t('next')}</Button>
      </div>
    </div>}
  </div>
}
const formSchema = z.object({ name: z.string().trim().min(1).max(100), role: z.enum(roles), department_id: z.string() })

function Editor({ group, session, create, edit }: { group: Group; session: Session; create?: boolean; edit?: boolean }) {
  const { id } = useParams()
  const { t } = useTranslation()
  const record = useQuery({ queryKey: [group,id], queryFn: () => api<Row>(group + '/' + id), enabled: Boolean(id) })
  if ((create || edit) && session.role !== 'admin') return <Navigate to={'/' + group} replace />
  if (record.error) return <Failure error={record.error} />
  if (id && !record.data) return <p role="status">{t('loading')}</p>
  if (create || edit) return <RecordForm key={id ?? 'new'} group={group} session={session} row={record.data?.data} />
  const row = record.data?.data
  if (!row) return null
  return <div className="rounded-lg border border-slate-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{row.name}</h2>
    <p>{t('version')} {row.version}</p>
    {row.role && <p>{t('role')} · {t(row.role)}</p>}
    {session.role === 'admin' && <Link to="edit">{t('edit')}</Link>}
  </div>
}
function RecordForm({ group, session, row }: { group: Group; session: Session; row?: Row }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const form = useForm({ resolver: zodResolver(formSchema), defaultValues: { name: row?.name ?? '', role: row?.role ?? 'staff', department_id: row?.department_id ?? '' } })
  const departments = useQuery({ queryKey: ['departments','select'], queryFn: async () => {
    const first = await api<Row[]>('departments?pageSize=50')
    if ((first.pagination?.total ?? 0) <= 50) return first.data
    return [...first.data,...(await api<Row[]>('departments?pageSize=50&page=2')).data]
  }, enabled: group === 'members' })
  const save = useMutation({
    mutationFn: (data: z.infer<typeof formSchema>) => api(group + (row ? '/' + row.id : ''), row ? 'PUT' : 'POST', session.csrf,
      { name: data.name, ...(group === 'members' ? { role: data.role, department_id: data.department_id || null } : {}), ...(row ? { version: row.version } : {}) }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: [group] }); navigate('/' + group) },
  })
  return <form className="max-w-xl space-y-4 rounded-lg border border-slate-200 bg-white p-5" onSubmit={form.handleSubmit(data => save.mutate(data))}>
    <h2 className="text-xl font-semibold">{t(row ? 'edit_record' : 'create_record')}</h2>
    <label className="grid gap-1">{t('name')}<input {...form.register('name')} required maxLength={100} /></label>
    {form.formState.errors.name && <p role="alert">{t('invalid_input')}</p>}
    {group === 'members' && <>
      <label className="grid gap-1">{t('role')}<select {...form.register('role')}>{roles.map(role => <option key={role} value={role}>{t(role)}</option>)}</select></label>
      <label className="grid gap-1">{t('department_id')}<select {...form.register('department_id')} disabled={!departments.data}>
        <option value="">{t('none')}</option>{departments.data?.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
      {departments.error && <Failure error={departments.error} />}
    </>}
    {save.error && <Failure error={save.error} />}
    <Button disabled={save.isPending || (group === 'members' && !departments.data)}>{t('save')}</Button>
  </form>
}

function Profile({ session }: { session: Session }) {
  const { t, i18n } = useTranslation()
  const query = useQuery({ queryKey: ['profile',session.role], queryFn: () =>
    api<{ name: string | null; department: string | null; role: Role; expires_at: number }>('profile') })
  if (query.error) return <Failure error={query.error} />
  const profile = query.data?.data
  if (!profile) return <p role="status">{t('loading')}</p>
  return <section className="max-w-xl space-y-3 rounded-lg border border-slate-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{profile.name ?? t(profile.role)}</h2>
    <dl className="grid grid-cols-2 gap-3">
      <dt>{t('role')}</dt><dd>{t(profile.role)}</dd>
      <dt>{t('department_id')}</dt><dd>{profile.department ?? t('none')}</dd>
      <dt>{t('session_expires_at')}</dt><dd>{new Date(profile.expires_at*1000).toLocaleString(i18n.language)}</dd>
    </dl>
  </section>
}

function Notifications({ session }: { session: Session }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notices = useQuery({ queryKey: ['notifications'], queryFn: () => api<Notice[]>('notifications') })
  const mark = useMutation({ mutationFn: (id: string) => api('notifications/' + id,'PUT',session.csrf),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }) })
  if (notices.error) return <Failure error={notices.error} />
  return <>{mark.error && <Failure error={mark.error} />}
    {notices.isPending ? <p role="status">{t('loading')}</p> : <ul className="space-y-2">{notices.data?.data.map(notice =>
      <li key={notice.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        {t(notice.message_key)} {!notice.read_at && <Button variant="outline" disabled={mark.isPending} onClick={() => mark.mutate(notice.id)}>{t('read')}</Button>}
      </li>)}</ul>}</>
}

function Audit() {
  const { t, i18n } = useTranslation()
  const query = useQuery({ queryKey: ['audit'], queryFn: () =>
    api<{ id: number; actor: Role; action: string; resource: string; record_id: string; occurred_at: number }[]>('audit') })
  if (query.error) return <Failure error={query.error} />
  if (!query.data) return <p role="status">{t('loading')}</p>
  return query.data.data.length ? <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
    {query.data.data.map(entry => <li className="p-3" key={entry.id}>
      <time>{new Date(entry.occurred_at*1000).toLocaleString(i18n.language)}</time> · {t(entry.actor)} · {t(entry.action)} · {t(entry.resource)}
    </li>)}</ul> : <p>{t('empty')}</p>
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><BrowserRouter basename="/suite"><App /></BrowserRouter></QueryClientProvider>,
)
