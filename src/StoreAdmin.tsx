import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, ArrowLeft, BarChart3, CircleDollarSign, Eye, KeyRound, LayoutDashboard, LifeBuoy, Package, Search, ShieldCheck, TicketPercent, Users, UserRoundCheck } from 'lucide-react'
import { invoke, money, supabase, type Product, type Order } from './lib'
import { SupportDesk } from './CustomerTools'

type License={id:string;product_id:string;owner_discord_id:string;active:boolean}
type Discount={code:string;percent:number;active:boolean;recipient_discord_id:string|null}
type Operations={products:Product[];orders:Order[];licenses:License[];discounts:Discount[]}
type Insights={views:number;sessions:number;revenue:number;orders:number;accounts:number;online:number;open_tickets:number;series:{day:string;views:number}[];pages:{path:string;views:number}[]}
type Account={id:string;display_name:string;discord_id:string;created_at:string;last_sign_in_at:string|null;last_seen_at:string|null;suspended:boolean}
const sections=[{name:'Overview',icon:LayoutDashboard},{name:'Accounts',icon:Users},{name:'Orders',icon:Package},{name:'Licenses',icon:KeyRound},{name:'Discounts',icon:TicketPercent},{name:'Support',icon:LifeBuoy}] as const
type Section=typeof sections[number]['name']
const number=(n:number)=>Number(n||0).toLocaleString()
const seen=(a:Account)=>!!a.last_seen_at&&Date.now()-Date.parse(a.last_seen_at)<300000
const date=(s:string|null)=>s?new Date(s).toLocaleString():'Never'
const message=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):'Request failed'

export function StaffLink(){
 const [staff,setStaff]=useState(false)
 useEffect(()=>{let live=true;supabase?.rpc('is_store_staff').then(({data})=>{if(live)setStaff(data===true)});return()=>{live=false}},[])
 return staff?<Link to="/admin">Admin dashboard</Link>:null
}

function Overview(){
 const [days,setDays]=useState(30),[stats,setStats]=useState<Insights|null>(null),[error,setError]=useState('')
 useEffect(()=>{
  let live=true
  async function load(){if(!supabase)return;const {data,error}=await supabase.rpc('admin_store_insights',{p_days:days});if(live){setError(error?.message||'');if(data)setStats(data as Insights)}}
  setStats(null);void load();const timer=setInterval(load,60000)
  return()=>{live=false;clearInterval(timer)}
 },[days])
 const max=Math.max(1,...(stats?.series||[]).map(s=>Number(s.views)))
 const metrics=[{label:'Page views',value:stats&&number(stats.views),icon:Eye},{label:'Browser sessions',value:stats&&number(stats.sessions),icon:Activity},{label:'Paid revenue',value:stats&&money(Number(stats.revenue)),icon:CircleDollarSign},{label:'Customer accounts',value:stats&&number(stats.accounts),icon:Users}]
 return <>
  <div className="admin-section-head"><div><div className="admin-kicker">STORE INTELLIGENCE</div><h2>Overview</h2><p>Traffic and sales across your storefront.</p></div>
   <select aria-label="Analytics date range" value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></div>
  {error&&<p className="error-box" role="alert">{error}</p>}
  <div className="admin-metrics">{metrics.map(({label,value,icon:Icon})=><div className="admin-metric" key={label}><span className="admin-icon"><Icon size={20}/></span><small>{label}</small><strong>{value??'—'}</strong></div>)}</div>
  <div className="admin-panels"><section className="admin-card"><div className="admin-card-head"><div><h3>Traffic over time</h3><p>Daily page views · UTC</p></div><BarChart3 size={20}/></div>
   {stats?<div className="traffic-chart" role="img" aria-label={'Daily page views for the last '+days+' days'}>{stats.series.map(s=><div className="chart-column" key={s.day} title={s.day+' · '+s.views+' views'}><i style={{height:Math.max(2,100*Number(s.views)/max)+'%'}}/></div>)}</div>:<p>Loading analytics…</p>}
   {stats&&<div className="chart-labels"><span>{stats.series[0]?.day}</span><span>{stats.series.at(-1)?.day}</span></div>}</section>
   <section className="admin-card"><div className="admin-card-head"><div><h3>Top pages</h3><p>By page views</p></div></div>
    {stats?.pages.length?stats.pages.map(p=><div className="admin-data-row" key={p.path}><span>{p.path}</span><strong>{number(p.views)}</strong></div>):<p>{stats?'No traffic recorded yet.':'Loading…'}</p>}</section></div>
  <div className="admin-panels"><section className="admin-card"><h3>Store activity</h3><div className="admin-data-row"><span>Paid orders in range</span><strong>{stats?number(stats.orders):'—'}</strong></div>
   <div className="admin-data-row"><span>Open support tickets</span><strong>{stats?number(stats.open_tickets):'—'}</strong></div>
   <div className="admin-data-row"><span>Accounts active in last 5 minutes</span><strong>{stats?number(stats.online):'—'}</strong></div></section>
   <section className="admin-card"><h3>About these metrics</h3><p>Sessions are random browser-tab identifiers. Traffic begins when tracking is enabled. Revenue includes paid and delivered orders in the selected period.</p></section></div>
 </>
}

function Accounts(){
 const [rows,setRows]=useState<Account[]>([]),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[offset,setOffset]=useState(0),[selected,setSelected]=useState<Account|null>(null)
 const [name,setName]=useState(''),[status,setStatus]=useState<'active'|'suspended'>('active'),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 const [revision,setRevision]=useState(0)
 useEffect(()=>{let live=true;setError('');if(supabase)void supabase.rpc('admin_store_accounts',{p_search:query,p_offset:offset}).then(({data,error})=>{if(live){if(error)setError(error.message);else setRows(data||[])}});return()=>{live=false}},[query,offset,revision])
 function edit(a:Account){setSelected(a);setName(a.display_name);setStatus(a.suspended?'suspended':'active');setNotice('');setError('')}
 async function save(e:React.FormEvent){e.preventDefault();if(!selected)return
  if(status==='suspended'&&!selected.suspended&&!window.confirm('Suspend this account? New sign-ins will be blocked.'))return
  setBusy(true);setError('');setNotice('')
  try{await invoke('store-admin',{action:'update-account',id:selected.id,display_name:name,status});setNotice('Account updated.');setSelected(null);setRevision(r=>r+1)}catch(e){setError(message(e))}finally{setBusy(false)}
 }
 return <><div className="admin-section-head"><div><div className="admin-kicker">CUSTOMER MANAGEMENT</div><h2>Accounts</h2><p>Inspect Discord accounts and manage storefront profiles.</p></div></div>
  {error&&<p className="error-box" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <form className="admin-search" onSubmit={e=>{e.preventDefault();setOffset(0);setQuery(search.trim())}}><Search size={18}/><input placeholder="Search name or Discord ID" value={search} onChange={e=>setSearch(e.target.value)}/><button className="primary-link">Search</button></form>
  {selected&&<form className="admin-card admin-edit ops-form" onSubmit={save}><h3>Edit storefront profile</h3><p>Discord ID {selected.discord_id}</p>
   <label>Display name<input maxLength={64} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label>Account status<select value={status} onChange={e=>setStatus(e.target.value as typeof status)}><option value="active">Active</option><option value="suspended">Suspended</option></select></label>
   <div className="admin-inline"><button className="primary-link" disabled={busy}>Save changes</button><button type="button" className="icon-button" onClick={()=>setSelected(null)}>Cancel</button></div></form>}
  <div className="admin-table"><div className="admin-table-head"><span>Account</span><span>Status</span><span>Last activity</span><span/></div>
   {rows.map(a=><div className="admin-table-row" key={a.id}><span><strong>{a.display_name}</strong><small>{a.discord_id}</small></span>
    <span><i className={'admin-pill '+(a.suspended?'danger':'')}>{a.suspended?'Suspended':seen(a)?'Active now':'Active'}</i></span><span>{date(a.last_seen_at||a.last_sign_in_at)}</span>
    <button className="icon-button" onClick={()=>edit(a)}>Edit</button></div>)}
   {!rows.length&&<p>No matching accounts.</p>}</div>
  <div className="admin-inline"><button className="icon-button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-50))}>Previous</button><span>Page {offset/50+1}</span><button className="icon-button" disabled={rows.length<50} onClick={()=>setOffset(offset+50)}>Next</button></div>
 </>
}

function OperationsPanel({section}:{section:Section}){
 const [data,setData]=useState<Operations|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 const [order,setOrder]=useState(''),[product,setProduct]=useState(''),[expiry,setExpiry]=useState(''),[key,setKey]=useState(''),[percent,setPercent]=useState(10)
 async function refresh(){setData(await invoke<Operations>('store-admin',{action:'dashboard'}))}
 useEffect(()=>{void refresh().catch(e=>setError(message(e)))},[])
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');setNotice('');try{await fn()}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <><div className="admin-section-head"><div><div className="admin-kicker">STORE OPERATIONS</div><h2>{section}</h2></div></div>
  {error&&<p className="error-box" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {section==='Orders'&&<div className="ops-stack">{data?.orders.map(o=><div className="admin-card" key={o.id}><strong>{o.id}</strong><p>{o.items.map(i=>i.name).join(', ')} · {o.status} · {money(o.total_cents)}</p></div>)}</div>}
  {section==='Licenses'&&<div className="ops-stack"><form className="admin-card ops-form" onSubmit={e=>{e.preventDefault();void run(async()=>{setKey('');const r=await invoke<{key:string}>('store-admin',{action:'issue-license',order_id:order,product_id:product,expires_at:expiry?new Date(expiry).toISOString():null});setKey(r.key);setNotice('Copy this key now and deliver it privately.');await refresh()})}}>
   <h3>Issue a license</h3><input required placeholder="Paid order UUID" value={order} onChange={e=>setOrder(e.target.value.trim())}/>
   <select required value={product} onChange={e=>setProduct(e.target.value)}><option value="">Select product</option>{data?.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
   <label>Expiry (optional)<input type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)}/></label><button className="primary-link" disabled={busy}>Issue key</button>{key&&<code className="license-key">{key}</code>}</form>
   {data?.licenses.map(l=><div className="admin-card" key={l.id}><strong>{data.products.find(p=>p.id===l.product_id)?.name||l.product_id}</strong><p>Discord {l.owner_discord_id} · {l.active?'Active':'Revoked'}</p>{l.active&&<button className="icon-button" disabled={busy} onClick={()=>void run(async()=>{await invoke('store-admin',{action:'revoke-license',id:l.id});setNotice('License revoked.');await refresh()})}>Revoke</button>}</div>)}</div>}
  {section==='Discounts'&&<div className="ops-stack"><form className="admin-card ops-form" onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await invoke<{code:string}>('store-admin',{action:'create-discount',percent});setNotice('Created '+r.code);await refresh()})}}>
   <h3>General discount</h3><select value={percent} onChange={e=>setPercent(Number(e.target.value))}>{[5,10,15].map(p=><option key={p} value={p}>{p}% off</option>)}</select><button className="primary-link" disabled={busy}>Generate code</button></form>
   {data?.discounts.map(d=><div className="admin-card" key={d.code}><strong>{d.code}</strong><p>{d.percent}% · {d.active?'Active':'Disabled'} · {d.recipient_discord_id||'General'}</p>
    {d.active&&/^NEXORA-[A-Z0-9]{6}$/.test(d.code)&&<button className="icon-button" disabled={busy} onClick={()=>void run(async()=>{await invoke('store-admin',{action:'revoke-discount',code:d.code});setNotice('Code disabled.');await refresh()})}>Disable</button>}</div>)}</div>}
 </>
}

export function StoreAdmin(){
 const [allowed,setAllowed]=useState<boolean|null>(null),[section,setSection]=useState<Section>('Overview')
 useEffect(()=>{if(!supabase){setAllowed(false);return}void supabase.rpc('is_store_staff').then(({data})=>setAllowed(data===true))},[])
 if(allowed===null)return <p>Checking staff access…</p>
 if(!allowed)return <section className="section narrow"><h1>Staff access required</h1><Link to="/">Return to store</Link></section>
 return <div className="admin-shell"><aside className="admin-sidebar"><div className="admin-brand"><span className="admin-icon"><ShieldCheck size={21}/></span><div><strong>Nexora Control</strong><small>Admin workspace</small></div></div>
  <nav aria-label="Admin navigation">{sections.map(({name,icon:Icon})=><button key={name} className={section===name?'active':''} onClick={()=>setSection(name)}><Icon size={18}/>{name}</button>)}</nav>
  <Link className="admin-back" to="/"><ArrowLeft size={16}/> Back to storefront</Link></aside>
  <main className="admin-content">{section==='Overview'?<Overview/>:section==='Accounts'?<Accounts/>:section==='Support'?<><div className="admin-section-head"><div><div className="admin-kicker">CUSTOMER OPERATIONS</div><h2>Support</h2></div></div><SupportDesk staff/></>:<OperationsPanel key={section} section={section}/>}</main>
 </div>
}
