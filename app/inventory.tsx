import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Routes, Route, useNavigate, useParams } from 'react-router-dom'
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import type { Session } from './api'
import { Button } from './ui'

type Product = {id:string; name:string; sku:string; category_id:string; supplier_id:string|null; reorder_point:number; version:number}
type Option = {id:string; name:string}
type Stock = {
  warehouses: (Option & {quantity:number; latest:number})[]
  movements: {id:string; kind:string; from_id:string|null; to_id:string|null; quantity:number; counted_quantity:number|null; reason:string; created_at:number}[]
}
type Report = Pick<Product,'id'|'sku'|'name'|'reorder_point'> & {stock:number}
const canManage = (session:Session)=>session.role==='admin'||session.role==='manager'

function ErrorState({ error }: {error?:Error|null}) {
  const {t}=useTranslation()
  return error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-red-900">{t(error.message,{defaultValue:t('error')})}</p> : null
}
export function Inventory({ session, directories }: {session:Session; directories:Record<string,ReactNode>}) {
  const {t}=useTranslation()
  return <div className="space-y-5">
    <nav aria-label={t('inventory')} className="flex flex-wrap gap-4 border-b border-slate-200 pb-3 text-sm">
      <Link to="/inventory">{t('inventory_report')}</Link><Link to="/inventory/products">{t('products')}</Link>
      {Object.keys(directories).map(key=><Link key={key} to={'/inventory/'+key}>{t(key)}</Link>)}
    </nav>
    <Routes>
      <Route index element={<InventoryReport />} />
      <Route path="products" element={<Products session={session} />} />
      <Route path="products/new" element={<ProductEditor session={session} />} />
      <Route path="products/:id" element={<ProductPage session={session} />} />
      <Route path="products/:id/edit" element={<ProductPage session={session} edit />} />
      {Object.entries(directories).map(([key,element])=><Route key={key} path={key+'/*'} element={element} />)}
    </Routes>
  </div>
}
function InventoryReport() {
  const {t}=useTranslation()
  const [onlyLow,setOnlyLow]=useState(false)
  const query=useQuery({queryKey:['inventory','report'],queryFn:()=>api<Report[]>('inventory/report')})
  const list=query.data?.data.filter(item=>!onlyLow||item.stock<=item.reorder_point)
  const low=query.data?.data.filter(item=>item.stock<=item.reorder_point).length
  return <section className="space-y-4">
    <ErrorState error={query.error} />
    {query.isPending && <p role="status">{t('loading')}</p>}
    {list && <>
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-950" role="status">{t('low_stock')} · {low}</p>
      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={onlyLow} onChange={e=>setOnlyLow(e.target.checked)} />{t('low_stock_only')}</label>
      <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full"><thead><tr>{['sku','name','stock','reorder_point'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
          <tbody>{list.map(item=><tr key={item.id}><td>{item.sku}</td><td><Link to={'products/'+item.id}>{item.name}</Link></td>
            <td>{item.stock}</td><td>{item.reorder_point}</td></tr>)}</tbody></table>
        {!list.length&&<p className="p-4">{t('empty')}</p>}
      </div>
    </>}
  </section>
}
function Products({session}:{session:Session}) {
  const {t}=useTranslation()
  const [q,setQ]=useState('')
  const [page,setPage]=useState(1)
  const [sort,setSort]=useState('asc')
  const query=useQuery({queryKey:['inventory','products',q,page,sort],queryFn:()=>api<Product[]>('inventory/products?'+
    new URLSearchParams({q,page:String(page),sort}))})
  return <section className="space-y-4">
    <div className="flex flex-wrap justify-between gap-3">
      <input type="search" aria-label={t('search_product')} placeholder={t('search_product')} maxLength={100} value={q} onChange={e=>{setQ(e.target.value);setPage(1)}} />
      {canManage(session)&&<Link className="rounded-md bg-slate-900 px-4 py-2 text-white" to="new">{t('create')}</Link>}
    </div>
    <ErrorState error={query.error}/>
    {query.isPending&&<p role="status">{t('loading')}</p>}
    {query.data&&<div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full"><thead><tr><th scope="col"><button onClick={()=>{setSort(sort==='asc'?'desc':'asc');setPage(1)}}>{t('sku')} {sort==='asc'?'↑':'↓'}</button></th>
        <th scope="col">{t('name')}</th><th scope="col">{t('reorder_point')}</th></tr></thead>
        <tbody>{query.data.data.map(item=><tr key={item.id}><td>{item.sku}</td><td><Link to={item.id}>{item.name}</Link></td><td>{item.reorder_point}</td></tr>)}</tbody>
      </table>
      {!query.data.data.length&&<p className="p-4">{t('empty')}</p>}
      <div className="flex justify-end gap-3 p-3">
        <Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>{t('previous')}</Button>
        <Button variant="outline" disabled={page*20>=(query.data.pagination?.total??0)} onClick={()=>setPage(page+1)}>{t('next')}</Button>
      </div>
    </div>}
  </section>
}
function useInventoryLists() {
  return useQuery({queryKey:['inventory','lookups'],queryFn:async()=>{
    const [categories,suppliers]=await Promise.all(['categories','suppliers'].map(async path=>{
      const start=await api<Option[]>('inventory/'+path+'?pageSize=50')
      if((start.pagination?.total??0)<=50)return start.data
      return [...start.data,...(await api<Option[]>('inventory/'+path+'?pageSize=50&page=2')).data]
    }))
    return {categories,suppliers}
  }})
}
type ProductForm = {name:string;sku:string;category_id:string;supplier_id:string;reorder_point:number}
function ProductEditor({session,product}:{session:Session;product?:Product}) {
  const {t}=useTranslation()
  const navigate=useNavigate()
  const cache=useQueryClient()
  const lists=useInventoryLists()
  const form=useForm<ProductForm>({ defaultValues:{
    name:product?.name??'',sku:product?.sku??'',category_id:product?.category_id??'',
    supplier_id:product?.supplier_id??'',reorder_point:product?.reorder_point??0,
  }})
  const save=useMutation({
    mutationFn:(data:ProductForm)=>api<{id:string}>('inventory/products'+(product?'/'+product.id:''),product?'PUT':'POST',session.csrf,
      {...data,supplier_id:data.supplier_id||null,...(product?{version:product.version}:{})}),
    onSuccess:async response=>{await cache.invalidateQueries({queryKey:['inventory']});navigate('/inventory/products/'+response.data.id)},
  })
  if(!canManage(session))return <ErrorState error={new Error('forbidden')}/>
  return <form className="grid max-w-2xl gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-2" onSubmit={form.handleSubmit(data=>save.mutate(data))}>
    <label className="grid gap-1">{t('name')}<input required maxLength={100} {...form.register('name')}/></label>
    <label className="grid gap-1">{t('sku')}<input required maxLength={40} {...form.register('sku')}/></label>
    <label className="grid gap-1">{t('category_id')}<select required {...form.register('category_id')}><option value="">{t('none')}</option>
      {lists.data?.categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label className="grid gap-1">{t('supplier_id')}<select {...form.register('supplier_id')}><option value="">{t('none')}</option>
      {lists.data?.suppliers.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label className="grid gap-1">{t('reorder_point')}<input type="number" min="0" max="1000000" required {...form.register('reorder_point',{valueAsNumber:true})}/></label>
    <ErrorState error={save.error??lists.error}/>
    <Button className="justify-self-start" disabled={!lists.data||save.isPending}>{t('save')}</Button>
  </form>
}

function ProductPage({session,edit}:{session:Session;edit?:boolean}) {
  const {t}=useTranslation()
  const {id}=useParams()
  const navigate=useNavigate()
  const cache=useQueryClient()
  const query=useQuery({queryKey:['inventory','product',id],queryFn:()=>api<Product>('inventory/products/'+id)})
  const remove=useMutation({
    mutationFn:(item:Product)=>api('inventory/products/'+item.id+'?version='+item.version,'DELETE',session.csrf),
    onSuccess:async()=>{await cache.invalidateQueries({queryKey:['inventory']});navigate('/inventory/products')},
  })
  const item=query.data?.data
  if(!item)return query.error?<ErrorState error={query.error}/>:<p role="status">{t('loading')}</p>
  if(edit)return <ProductEditor session={session} product={item}/>
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5">
      <div><h2 className="text-xl font-semibold">{item.name}</h2><p>{item.sku}</p></div>
      {canManage(session)&&<div className="flex items-center gap-3"><Link to="edit">{t('edit')}</Link>
        <Button variant="outline" disabled={remove.isPending} onClick={()=>{if(window.confirm(t('confirmDelete')))remove.mutate(item)}}>{t('delete')}</Button>
      </div>}
    </div>
    <ErrorState error={remove.error}/>
    <StockCard product={item} session={session}/>
  </section>
}
type Movement = {kind:string;from_id:string;to_id:string;quantity:number;reason:string}
function StockCard({ product,session }:{product:Product;session:Session}) {
  const {t,i18n}=useTranslation()
  const cache=useQueryClient()
  const key=['inventory','stock',product.id]
  const query=useQuery({queryKey:key,queryFn:()=>api<Stock>('inventory/stock/'+product.id)})
  const form=useForm<Movement>({defaultValues:{kind:'receipt',from_id:'',to_id:'',reason:''}})
  const kind=form.watch('kind')
  const stock=query.data?.data
  const move=useMutation({
    mutationFn:(data:Movement)=>api('inventory/movements','POST',session.csrf,{
      ...data,product_id:product.id,from_id:['receipt','count'].includes(data.kind)?null:data.from_id||null,
      to_id:data.kind==='issue'?null:data.to_id||null,
      ...(data.kind==='count'?{expected_sequence:stock?.warehouses.find(item=>item.id===data.to_id)?.latest}:{}),
    }),
    onSuccess:async()=>{form.reset();await cache.invalidateQueries({queryKey:['inventory']})},
  })
  const choose=(side:'from_id'|'to_id',required:boolean)=><label className="grid gap-1">{t(side)}<select required={required} {...form.register(side)}>
    <option value="">{t('none')}</option>{stock?.warehouses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
  if(!stock)return query.error?<ErrorState error={query.error}/>:<p role="status">{t('loading')}</p>
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">{stock.warehouses.map(warehouse=><div key={warehouse.id} className="rounded-lg border border-slate-200 bg-white p-4">
      <p>{warehouse.name}</p><strong className="text-xl">{warehouse.quantity}</strong></div>)}</div>
    {session.role!=='viewer'&&<form className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2"
      onSubmit={form.handleSubmit(data=>move.mutate(data))}>
      <label className="grid gap-1">{t('movement_kind')}<select {...form.register('kind')}>
        {['receipt','issue','transfer',...(canManage(session)?['adjustment','count']:[])].map(option=><option value={option} key={option}>{t(option)}</option>)}</select></label>
      <label className="grid gap-1">{t(kind==='count'?'counted_quantity':'quantity')}
        <input type="number" min={kind==='count'?0:1} max="1000000" required {...form.register('quantity',{valueAsNumber:true})}/></label>
      {!['receipt','count'].includes(kind)&&choose('from_id',kind!=='adjustment')}
      {kind!=='issue'&&choose('to_id',kind!=='adjustment')}
      <label className="grid gap-1">{t('reason')}<input required maxLength={120} {...form.register('reason')}/></label>
      <div className="flex items-end"><Button disabled={move.isPending}>{t('save')}</Button></div>
      <ErrorState error={move.error}/>
      {move.isSuccess&&<p role="status">{t('saved')}</p>}
    </form>}
    <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <h3 className="p-4 font-semibold">{t('stock_card')}</h3>
      <table className="w-full"><thead><tr>{['accounting_date','movement_kind','from_id','to_id','quantity','counted_quantity','reason'].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
        <tbody>{stock.movements.map(move=><tr key={move.id}>
          <td>{new Date(move.created_at*1000).toLocaleString(i18n.language)}</td><td>{t(move.kind)}</td>
          <td>{stock.warehouses.find(item=>item.id===move.from_id)?.name??'–'}</td><td>{stock.warehouses.find(item=>item.id===move.to_id)?.name??'–'}</td>
          <td>{move.quantity}</td><td>{move.counted_quantity??'–'}</td><td>{move.reason}</td>
        </tr>)}</tbody>
      </table>
      {!stock.movements.length&&<p className="p-4">{t('empty')}</p>}
    </div>
  </div>
}
