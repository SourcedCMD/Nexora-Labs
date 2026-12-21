import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCheck, Headset, MessageCircle, Plus, Search, Send, Ticket as TicketIcon, X } from 'lucide-react'
import { supabase } from './lib'

type Ticket={id:string;subject:string;status:'open'|'closed';category:string;updated_at:string;created_at:string;user_id:string}
type Message={id:string;author_id:string;body:string;created_at:string}
type Read={ticket_id:string;read_at:string}
const categories=[['general','General question'],['billing','Billing & payments'],['product','Product access'],['license','Licensing'],['technical','Technical issue']] as const
const categoryName=(c:string)=>categories.find(([id])=>id===c)?.[1]||'General question'
const failure=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):'Request failed'
const stamp=(s:string)=>new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})

function NewTicket({close,created}:{close:()=>void;created:(id:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [subject,setSubject]=useState(''),[body,setBody]=useState(''),[category,setCategory]=useState('general'),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{dialog.current?.showModal()},[])
 async function submit(e:React.FormEvent){
  e.preventDefault();if(!supabase)return
  setBusy(true);setError('')
  try{
   const r=await supabase.rpc('create_categorized_support_ticket',{p_subject:subject.trim(),p_body:body.trim(),p_category:category})
   if(r.error)throw r.error
   created(String(r.data))
  }catch(e){setError(failure(e))}finally{setBusy(false)}
 }
 return <dialog ref={dialog} className="ticket-dialog" onClose={close}>
  <div className="ticket-dialog-head"><div><div className="admin-kicker">SUPPORT REQUEST</div><h2>Open a ticket</h2></div><button type="button" className="icon-button" onClick={close} aria-label="Close dialog"><X size={18}/></button></div>
  <form className="ops-form" onSubmit={submit}>
   <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>Subject<input required minLength={3} maxLength={150} placeholder="Briefly describe your issue" value={subject} onChange={e=>setSubject(e.target.value)}/></label>
   <label>Details<textarea required maxLength={4000} placeholder="What happened? Include an order ID if relevant. Avoid passwords and payment details." value={body} onChange={e=>setBody(e.target.value)}/></label>
   {error&&<p className="error-box" role="alert">{error}</p>}
   <button className="primary-link" disabled={busy}><Send size={16}/> {busy?'Creating…':'Create ticket'}</button>
  </form>
 </dialog>
}

export function SupportDesk({staff=false}:{staff?:boolean}){
 const [tickets,setTickets]=useState<Ticket[]>([]),[reads,setReads]=useState<Record<string,string>>({}),[selected,setSelected]=useState('')
 const [messages,setMessages]=useState<Message[]>([]),[userId,setUserId]=useState(''),[filter,setFilter]=useState<'all'|'open'|'closed'>('all'),[search,setSearch]=useState('')
 const [creating,setCreating]=useState(false),[reply,setReply]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[messageLoading,setMessageLoading]=useState(false)
 const [revision,setRevision]=useState(0)
 const refresh=useCallback(()=>setRevision(n=>n+1),[])
 useEffect(()=>{
  if(!supabase){setError('Support is unavailable.');setLoading(false);return}
  let live=true
  async function load(){
   const [t,r]=await Promise.all([
    supabase!.from('support_tickets').select('*').order('updated_at',{ascending:false}).limit(100),
    supabase!.from('ticket_reads').select('ticket_id,read_at')
   ])
   if(!live)return
   if(t.error||r.error){setError(failure(t.error||r.error));setLoading(false);return}
   setTickets((t.data||[]) as Ticket[])
   setReads(Object.fromEntries(((r.data||[]) as Read[]).map(x=>[x.ticket_id,x.read_at])))
   setLoading(false)
  }
  void load().catch(e=>{if(live){setError(failure(e));setLoading(false)}})
  void supabase.auth.getSession().then(({data})=>{if(live)setUserId(data.session?.user.id||'')})
  const timer=setInterval(()=>void load().catch(()=>{}),30000)
  return()=>{live=false;clearInterval(timer)}
 },[revision])
 useEffect(()=>{
  if(!supabase||!selected){setMessages([]);return}
  let live=true
  setMessageLoading(true)
  async function loadMessages(){
   const r=await supabase!.from('ticket_messages').select('id,author_id,body,created_at').eq('ticket_id',selected).order('created_at')
   if(!live)return
   if(r.error){setError(failure(r.error));setMessageLoading(false);return}
   setMessages((r.data||[]) as Message[]);setMessageLoading(false)
   if(document.visibilityState==='visible'){
    const mark=await supabase!.rpc('mark_support_ticket_read',{p_ticket:selected})
    if(live&&!mark.error)setReads(prev=>({...prev,[selected]:new Date().toISOString()}))
   }
  }
  void loadMessages().catch(e=>{if(live){setError(failure(e));setMessageLoading(false)}})
  const timer=setInterval(()=>void loadMessages().catch(()=>{}),30000)
  return()=>{live=false;clearInterval(timer)}
 },[selected,revision])
 const current=tickets.find(t=>t.id===selected)
 const visible=tickets.filter(t=>(filter==='all'||t.status===filter)&&[t.subject,t.id,categoryName(t.category)].join(' ').toLowerCase().includes(search.toLowerCase()))
 const unread=(t:Ticket)=>!reads[t.id]||Date.parse(t.updated_at)>Date.parse(reads[t.id])
 async function action(name:string,args:Record<string,unknown>){
  if(!supabase)throw Error('Support is unavailable')
  const r=await supabase.rpc(name,args);if(r.error)throw r.error
 }
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn()}catch(e){setError(failure(e))}finally{setBusy(false)}}
 return <section className={'support-workspace '+(selected?'has-selection':'')}>
  {!staff&&<div className="support-heading"><div className="support-title-icon"><Headset size={24}/></div><div><div className="admin-kicker">NEXORA SUPPORT</div><h1>Support center</h1><p>Manage your requests and talk with our team.</p></div>
   <button className="primary-link" onClick={()=>setCreating(true)}><Plus size={17}/> New ticket</button></div>}
  {error&&<p className="error-box" role="alert">{error}</p>}
  <div className="support-layout">
   <aside className="ticket-inbox"><div className="inbox-head"><h2>{staff?'Support inbox':'Your tickets'}</h2><span>{tickets.length}</span></div>
    <label className="ticket-search"><Search size={16}/><input placeholder="Search tickets" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <div className="ticket-filters">{(['all','open','closed'] as const).map(f=><button key={f} className={filter===f?'active':''} onClick={()=>setFilter(f)}>{f[0].toUpperCase()+f.slice(1)}</button>)}</div>
    <div className="ticket-list">{loading?<p>Loading tickets…</p>:!visible.length?<div className="inbox-empty"><TicketIcon size={24}/><p>{tickets.length?'No matching tickets.':'No tickets yet.'}</p></div>:visible.map(t=><button key={t.id} className={'ticket-item '+(selected===t.id?'selected':'')} onClick={()=>{setSelected(t.id);setMessages([]);setReply('');setError('')}}>
     <span className="ticket-item-top"><span className={'ticket-status '+t.status}>{t.status}</span>{unread(t)&&<i className="ticket-unread" aria-label="Unread"/>}</span>
     <strong>{t.subject}</strong><small>{categoryName(t.category)} · {stamp(t.updated_at)}</small></button>)}</div>
   </aside>
   <div className="ticket-conversation">
    {!current?<div className="conversation-empty"><span><MessageCircle size={30}/></span><h2>{tickets.length?'Select a ticket':'How can we help?'}</h2>
      <p>{tickets.length?'Choose a request to read its conversation.':'Open a support ticket to start a conversation with the Nexora team.'}</p>
      {!staff&&!tickets.length&&<button className="primary-link" onClick={()=>setCreating(true)}><Plus size={16}/> Open a ticket</button>}</div>:<>
     <div className="conversation-head"><button className="ticket-back icon-button" onClick={()=>{setSelected('');setMessages([])}} aria-label="Back to tickets"><ArrowLeft size={17}/></button>
      <div><small>#{current.id.slice(0,8)} · {categoryName(current.category)}</small><h2>{current.subject}</h2></div><span className={'ticket-status '+current.status}>{current.status}</span></div>
     <div className="conversation-messages">{messageLoading?<p>Loading conversation…</p>:messages.map(m=><div className={'ticket-message '+(m.author_id===userId?'own':'')} key={m.id}>
      <small>{m.author_id===current.user_id?'Customer':'Nexora support'} · {stamp(m.created_at)}</small><p>{m.body}</p></div>)}</div>
     {current.status==='open'?<div className="conversation-compose"><form className="ops-form" onSubmit={e=>{e.preventDefault();void run(async()=>{await action('reply_support_ticket',{p_ticket:selected,p_body:reply.trim()});setReply('');refresh()})}}>
       <textarea required maxLength={4000} placeholder="Write a reply…" value={reply} onChange={e=>setReply(e.target.value)}/><div className="admin-inline"><button className="primary-link" disabled={busy||!reply.trim()}><Send size={15}/> Send reply</button>
       <button type="button" className="icon-button" disabled={busy} onClick={()=>{if(window.confirm('Close this ticket?'))void run(async()=>{await action('resolve_support_ticket',{p_ticket:selected});refresh()})}}><CheckCheck size={16}/> Close ticket</button></div>
      </form></div>:<div className="conversation-compose"><p>This ticket is closed. Open a new ticket if you need further help.</p></div>}
    </>}
   </div>
  </div>
  {creating&&<NewTicket close={()=>setCreating(false)} created={id=>{setCreating(false);setSelected(id);setFilter('all');setSearch('');refresh()}}/>}
 </section>
}
