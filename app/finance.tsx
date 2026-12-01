import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from './api'
import type { Session } from './api'
import { Button } from './ui'

type Transaction = {
  id: string; memo: string; amount_minor: number; source_id: string | null; destination_id: string | null
  category_id: string | null; department_id: string | null; payment_reference: string | null
  accounting_date: string; state: 'draft' | 'submitted' | 'approved' | 'posted'; version: number
  reverses_id: string | null
}
type Option = { id: string; name: string }
type Budget = { id: string; category_id: string; department_id: string; period: string; limit_minor: number; spent_minor: number; version: number }
type Report = {
  accounts: (Option & { balance_minor: number })[]
  months: { period: string; income_minor: number; expense_minor: number }[]
  budgets: Budget[]
}

function money(value: number, locale: string) {
  return new Intl.NumberFormat(locale,{ style:'currency',currency:'THB' }).format(value/100)
}
function amountMinor(value: string) {
  const [baht,satang=''] = value.split('.')
  return Number(baht)*100 + Number(satang.padEnd(2,'0'))
}
function writeAllowed(session: Session) { return session.role !== 'viewer' }
function manageAllowed(session: Session) { return session.role === 'admin' || session.role === 'manager' }
function Result({ error, pending }: { error?: Error | null; pending?: boolean }) {
  const { t } = useTranslation()
  return <>{pending && <p role="status">{t('loading')}</p>}
    {error && <p className="rounded-md bg-red-50 p-3 text-red-900" role="alert">{t(error.message,{ defaultValue:t('error') })}</p>}</>
}

export function Finance({ session, accounts, categories }: { session: Session; accounts: React.ReactNode; categories: React.ReactNode }) {
  const { t } = useTranslation()
  return <div className="space-y-5">
    <nav aria-label={t('finance')} className="flex flex-wrap gap-4 border-b border-slate-200 pb-3 text-sm">
      <Link to="/finance">{t('dashboard')}</Link>
      <Link to="/finance/transactions">{t('transactions')}</Link>
      <Link to="/finance/accounts">{t('accounts')}</Link>
      <Link to="/finance/categories">{t('categories')}</Link>
      <Link to="/finance/budgets">{t('budgets')}</Link>
    </nav>
    <Routes>
      <Route index element={<FinanceReport />} />
      <Route path="transactions" element={<Transactions session={session} />} />
      <Route path="transactions/new" element={<TransactionEditor session={session} />} />
      <Route path="transactions/:id" element={<TransactionDetail session={session} />} />
      <Route path="transactions/:id/edit" element={<TransactionDetail session={session} edit />} />
      <Route path="budgets" element={<Budgets session={session} />} />
      <Route path="accounts/*" element={accounts} />
      <Route path="categories/*" element={categories} />
    </Routes>
  </div>
}
function FinanceReport() {
  const { t,i18n } = useTranslation()
  const report = useQuery({ queryKey:['finance','report'],queryFn:()=>api<Report>('finance/report') })
  const data = report.data?.data
  return <><Result error={report.error} pending={report.isPending} />{data && <>
    <div className="grid gap-4 sm:grid-cols-3">{data.accounts.map(account => <div key={account.id} className="rounded-lg border border-slate-200 bg-white p-5">
      <p>{account.name}</p><strong className="text-xl">{money(account.balance_minor,i18n.language)}</strong>
    </div>)}</div>
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-lg font-semibold">{t('monthly_finance')}</h2>
      {data.months.length ? <>
        <div className="h-64 overflow-hidden" aria-hidden="true"><ResponsiveContainer>
          <BarChart accessibilityLayer={false} data={data.months.map(row => ({ ...row, income:row.income_minor/100, expense:row.expense_minor/100 }))}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="period" /><YAxis /><Tooltip />
            <Bar dataKey="income" name={t('income')} fill="#1d4ed8" /><Bar dataKey="expense" name={t('expense')} fill="#64748b" />
          </BarChart>
        </ResponsiveContainer></div>
        <table className="w-full"><thead><tr><th scope="col">{t('period')}</th><th scope="col">{t('income')}</th><th scope="col">{t('expense')}</th></tr></thead>
          <tbody>{data.months.map(row=><tr key={row.period}><td>{row.period}</td><td>{money(row.income_minor,i18n.language)}</td><td>{money(row.expense_minor,i18n.language)}</td></tr>)}</tbody>
        </table>
      </> : <p>{t('empty')}</p>}
    </section>
  </>}</>
}

function Transactions({ session }: { session: Session }) {
  const { t,i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [q,setQ] = useState('')
  const [state,setState] = useState('')
  const [sort,setSort] = useState('desc')
  const [page,setPage] = useState(1)
  const list = useQuery({ queryKey:['finance','transactions',q,state,sort,page],queryFn:()=>api<Transaction[]>('finance/transactions?' +
    new URLSearchParams({q,state,sort,page:String(page)})) })
  const importer = useMutation({
    mutationFn:async (file: File)=>api('finance/csv','POST',session.csrf,{csv:await file.text()}),
    onSuccess:()=>queryClient.invalidateQueries({queryKey:['finance']}),
  })
  return <section className="space-y-4">
    <div className="flex flex-wrap gap-3">
      <input type="search" aria-label={t('search')} placeholder={t('memo')} maxLength={100} value={q} onChange={event=>{ setQ(event.target.value);setPage(1) }} />
      <select aria-label={t('state')} value={state} onChange={event=>{setState(event.target.value);setPage(1)}}>
        <option value="">{t('all_states')}</option>{['draft','submitted','approved','posted'].map(state=><option key={state} value={state}>{t(state)}</option>)}
      </select>
      <a className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" href="/api/v1/finance/csv">{t('export_csv')}</a>
      {writeAllowed(session) && <Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to="new">{t('create')}</Link>}
    </div>
    {writeAllowed(session) && <form className="flex flex-wrap items-end gap-2"
      onSubmit={event=>{event.preventDefault(); const file=new FormData(event.currentTarget).get('csv'); if(file instanceof File) importer.mutate(file)}}>
      <label className="grid gap-1 text-sm">{t('import_csv')}<input type="file" name="csv" accept=".csv,text/csv" required /></label>
      <Button type="submit" disabled={importer.isPending}>{t('upload')}</Button>
    </form>}
    <Result error={list.error ?? importer.error} pending={list.isPending || importer.isPending} />
    {importer.isSuccess && <p role="status">{t('saved')}</p>}
    {list.data && <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full"><thead><tr><th scope="col">{t('memo')}</th><th scope="col"><button onClick={()=>{setSort(sort==='asc'?'desc':'asc');setPage(1)}}>
        {t('accounting_date')} {sort==='asc'?'↑':'↓'}</button></th><th scope="col">{t('amount_minor')}</th><th scope="col">{t('state')}</th></tr></thead>
        <tbody>{list.data.data.map(row=><tr key={row.id}><td><Link to={row.id}>{row.memo}</Link></td>
          <td>{row.accounting_date}</td><td>{money(row.amount_minor,i18n.language)}</td><td>{t(row.state)}</td></tr>)}</tbody>
      </table>
      {!list.data.data.length && <p className="p-4">{t('empty')}</p>}
      <div className="flex justify-end gap-2 p-3"><Button variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>{t('previous')}</Button>
        <Button variant="outline" disabled={page*20 >= (list.data.pagination?.total ?? 0)} onClick={()=>setPage(page+1)}>{t('next')}</Button></div>
    </div>}
  </section>
}

function useFinanceOptions() {
  return useQuery({ queryKey:['finance','options'],queryFn:async ()=>{
    const lists=await Promise.all(['finance/accounts','finance/categories','departments'].map(async route=>{
      const first=await api<Option[]>(route+'?pageSize=50')
      if ((first.pagination?.total ?? 0)<=50) return first.data
      return [...first.data,...(await api<Option[]>(route+'?pageSize=50&page=2')).data]
    }))
    return { accounts:lists[0],categories:lists[1],departments:lists[2] }
  }})
}

function TransactionDetail({ session,edit }: { session: Session; edit?: boolean }) {
  const { id } = useParams()
  const { t,i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const detail = useQuery({ queryKey:['finance','transactions',id],queryFn:()=>api<Transaction>('finance/transactions/'+id) })
  const options = useFinanceOptions()
  const row = detail.data?.data
  const command = useMutation({
    mutationFn:(action:string)=>action==='delete'
      ? api(`finance/transactions/${id}?version=${row?.version}`,'DELETE',session.csrf)
      : api(`finance/transactions/${id}/${action}`,'POST',session.csrf,{version:row?.version}),
    onSuccess:async (_,action)=>{ await queryClient.invalidateQueries({queryKey:['finance']}); if(action==='delete') navigate('/finance/transactions') },
  })
  if (!row) return <Result error={detail.error} pending={detail.isPending} />
  if (edit && row.state==='draft' && writeAllowed(session)) return <TransactionEditor session={session} row={row} />
  const action = row.reverses_id ? undefined : ({draft:'submit',submitted:'approve',approved:'post',posted:'reverse'} as const)[row.state]
  const name = (list: Option[] | undefined, id: string | null) => id ? list?.find(item=>item.id===id)?.name ?? id : t('none')
  return <section className="max-w-2xl space-y-4 rounded-lg border border-slate-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{row.memo}</h2>
    <p>{money(row.amount_minor,i18n.language)} · {row.accounting_date} · {t(row.state)}</p>
    <dl className="grid grid-cols-2 gap-2">{Object.entries({
      source_id:name(options.data?.accounts,row.source_id), destination_id:name(options.data?.accounts,row.destination_id),
      category_id:name(options.data?.categories,row.category_id), department_id:name(options.data?.departments,row.department_id),
      payment_reference:row.payment_reference ?? t('none'),
    }).map(([key,value])=><div key={key}><dt className="text-sm text-slate-600">{t(key)}</dt><dd>{value}</dd></div>)}</dl>
    <Result error={command.error ?? options.error} />
    {command.isSuccess && <p role="status">{t('saved')}</p>}
    <div className="flex flex-wrap items-center gap-3">
      {row.state==='draft' && writeAllowed(session) && <><Link to={'edit'}>{t('edit')}</Link>
        <Button variant="outline" disabled={command.isPending} onClick={()=>{if(window.confirm(t('confirmDelete'))) command.mutate('delete')}}>{t('delete')}</Button></>}
      {action && (action==='submit' ? writeAllowed(session) : manageAllowed(session)) &&
        <Button disabled={command.isPending} onClick={()=>command.mutate(action)}>{t(action)}</Button>}
      {row.reverses_id && <Link to={'/finance/transactions/'+row.reverses_id}>{t('original_transaction')}</Link>}
    </div>
    {row.state==='posted' && !row.reverses_id && <Payments transaction={row} session={session} />}
  </section>
}
type Payment = { id:string; amount_minor:number; reference:string; paid_on:string }
type PaymentForm = { amount:string; reference:string; paid_on:string }
function Payments({ transaction,session }: { transaction: Transaction; session: Session }) {
  const { t,i18n } = useTranslation()
  const queryClient = useQueryClient()
  const path = 'finance/transactions/'+transaction.id+'/payments'
  const key = ['finance','payments',transaction.id]
  const list = useQuery({queryKey:key,queryFn:()=>api<Payment[]>(path)})
  const form = useForm<PaymentForm>()
  const save = useMutation({
    mutationFn:({amount,...data}:PaymentForm)=>api(path,'POST',session.csrf,{ ...data,amount_minor:amountMinor(amount) }),
    onSuccess:async()=>{form.reset();await queryClient.invalidateQueries({queryKey:key})},
  })
  return <div className="space-y-3 border-t border-slate-200 pt-4">
    <h3 className="font-semibold">{t('finance-payments')}</h3>
    <Result error={list.error ?? save.error} pending={list.isPending} />
    {list.data?.data.length ? <ul className="space-y-2">{list.data.data.map(payment=><li key={payment.id}>
      {payment.paid_on} · {payment.reference} · {money(payment.amount_minor,i18n.language)}</li>)}</ul> :
      list.data && <p>{t('empty')}</p>}
    {manageAllowed(session) && <form className="flex flex-wrap items-end gap-2" onSubmit={form.handleSubmit(data=>save.mutate(data))}>
      <label className="grid gap-1">{t('payment_reference')}<input required maxLength={80} {...form.register('reference')} /></label>
      <label className="grid gap-1">{t('amount_minor')}<input required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" {...form.register('amount')} /></label>
      <label className="grid gap-1">{t('paid_on')}<input type="date" required {...form.register('paid_on')} /></label>
      <Button disabled={save.isPending}>{t('save')}</Button>
    </form>}
  </div>
}
type TransactionForm = Record<'memo'|'amount'|'source_id'|'destination_id'|'category_id'|'department_id'|'payment_reference'|'accounting_date',string>
function TransactionEditor({ session,row }: { session: Session; row?: Transaction }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const options = useFinanceOptions()
  const form = useForm<TransactionForm>({defaultValues:{
    memo:row?.memo ?? '',amount:row ? (row.amount_minor/100).toFixed(2) : '',source_id:row?.source_id ?? '',
    destination_id:row?.destination_id ?? '',category_id:row?.category_id ?? '',department_id:row?.department_id ?? '',
    payment_reference:row?.payment_reference ?? '',accounting_date:row?.accounting_date ?? new Date().toISOString().slice(0,10),
  }})
  const save = useMutation({
    mutationFn:({amount,...fields}:TransactionForm)=>api<{id:string}>('finance/transactions'+(row?'/'+row.id:''),
      row?'PUT':'POST',session.csrf,{
        ...fields,amount_minor:amountMinor(amount), source_id:fields.source_id||null,destination_id:fields.destination_id||null,
        category_id:fields.category_id||null,department_id:fields.department_id||null,payment_reference:fields.payment_reference||null,
        ...(row?{version:row.version}:{}),
      }),
    onSuccess:async result=>{ await queryClient.invalidateQueries({queryKey:['finance']}); navigate('/finance/transactions/'+result.data.id) },
  })
  if (!writeAllowed(session)) return <Result error={new Error('forbidden')} />
  const choices = { source_id:options.data?.accounts,destination_id:options.data?.accounts,
    category_id:options.data?.categories,department_id:options.data?.departments } as const
  return <form className="grid max-w-2xl gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-2"
    onSubmit={form.handleSubmit(values=>save.mutate(values))}>
    <label className="grid gap-1">{t('memo')}<input required maxLength={150} {...form.register('memo')} /></label>
    <label className="grid gap-1">{t('amount_minor')}<input required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" {...form.register('amount')} /></label>
    {Object.entries(choices).map(([key,list]) => <label className="grid gap-1" key={key}>{t(key)}
      <select {...form.register(key as keyof TransactionForm)}><option value="">{t('none')}</option>
        {list?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>)}
    <label className="grid gap-1">{t('accounting_date')}<input type="date" required {...form.register('accounting_date')} /></label>
    <label className="grid gap-1">{t('payment_reference')}<input maxLength={80} {...form.register('payment_reference')} /></label>
    <p className="text-sm text-slate-600 sm:col-span-2">{t('finance_entry_help')}</p>
    <Result error={options.error ?? save.error} pending={options.isPending} />
    <Button className="justify-self-start" disabled={!options.data || save.isPending}>{t('save')}</Button>
  </form>
}

type BudgetForm = { category_id:string; department_id:string; period:string; amount:string }
function Budgets({ session }: { session: Session }) {
  const { t,i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [editing,setEditing] = useState<Budget>()
  const options = useFinanceOptions()
  const report = useQuery({queryKey:['finance','report'],queryFn:()=>api<Report>('finance/report')})
  const form = useForm<BudgetForm>({ defaultValues:{category_id:'',department_id:'',period:'',amount:''} })
  const save = useMutation({
    mutationFn:({ amount,...fields }: BudgetForm)=>api('finance/budgets'+(editing?'/'+editing.id:''),editing?'PUT':'POST',session.csrf,
      {...fields,limit_minor:amountMinor(amount),...(editing?{version:editing.version}:{})}),
    onSuccess:async()=>{setEditing(undefined);form.reset();await queryClient.invalidateQueries({queryKey:['finance','report']})},
  })
  const remove = useMutation({
    mutationFn:(row:Budget)=>api(`finance/budgets/${row.id}?version=${row.version}`,'DELETE',session.csrf),
    onSuccess:()=>queryClient.invalidateQueries({queryKey:['finance','report']}),
  })
  return <section className="space-y-4">
    {manageAllowed(session) && <form onSubmit={form.handleSubmit(values=>save.mutate(values))}
      className="grid max-w-2xl gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-2">
      <label className="grid gap-1">{t('category_id')}<select required {...form.register('category_id')}><option value="">{t('none')}</option>
        {options.data?.categories.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label className="grid gap-1">{t('department_id')}<select required {...form.register('department_id')}><option value="">{t('none')}</option>
        {options.data?.departments.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label className="grid gap-1">{t('period')}<input required type="month" {...form.register('period')} /></label>
      <label className="grid gap-1">{t('budget_limit')}<input required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" {...form.register('amount')} /></label>
      <Button className="justify-self-start" disabled={!options.data || save.isPending}>{t(editing?'save':'create')}</Button>
      {editing && <Button type="button" variant="outline" onClick={()=>{setEditing(undefined);form.reset()}}>{t('cancel')}</Button>}
    </form>}
    <Result error={options.error ?? report.error ?? save.error ?? remove.error} pending={report.isPending} />
    {report.data && <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full"><thead><tr>{['period','category_id','department_id','budget_limit','spent','actions'].map(key=><th key={key} scope="col">{t(key)}</th>)}</tr></thead>
        <tbody>{report.data.data.budgets.map(row=><tr key={row.id}>
          <td>{row.period}</td><td>{options.data?.categories.find(item=>item.id===row.category_id)?.name ?? row.category_id}</td>
          <td>{options.data?.departments.find(item=>item.id===row.department_id)?.name ?? row.department_id}</td>
          <td>{money(row.limit_minor,i18n.language)}</td><td>{money(row.spent_minor,i18n.language)}</td>
          <td>{manageAllowed(session) && <div className="flex gap-2"><Button variant="outline" onClick={()=>{
            setEditing(row);form.reset({category_id:row.category_id,department_id:row.department_id,period:row.period,amount:(row.limit_minor/100).toFixed(2)})
          }}>{t('edit')}</Button><Button variant="outline" disabled={remove.isPending} onClick={()=>{
            if(window.confirm(t('confirmDelete'))) remove.mutate(row)
          }}>{t('delete')}</Button></div>}</td>
        </tr>)}</tbody></table>
      {!report.data.data.budgets.length && <p className="p-4">{t('empty')}</p>}
    </div>}
  </section>
}
