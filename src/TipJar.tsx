import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Coffee, Heart, ShieldCheck, ArrowRight, Sparkles } from 'lucide-react'
import { invoke, supabase, money } from './lib'

type Tip={name:string;message:string|null;amount_cents:number;created_at:string}
type Feed={total_cents:number;count:number;recent:Tip[]}
export function TipJarButton() {
  return <Link className="footer-tip" to="/tip-jar"><Coffee size={16}/> Tip jar</Link>
}
export function TipJarPage() {
  const [amount,setAmount]=useState('5'),[name,setName]=useState(''),[message,setMessage]=useState('')
  const [publish,setPublish]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const [feed,setFeed]=useState<Feed|null>(null),[feedError,setFeedError]=useState('')
  useEffect(()=>{
    let live=true
    async function load(){
      if(!supabase)return
      const {data,error}=await supabase.rpc('tip_jar_feed')
      if(!live)return
      if(error)setFeedError('Recent tips are unavailable. Check the latest database migration.')
      else{setFeed(data as Feed);setFeedError('')}
    }
    void load();const timer=setInterval(load,30000)
    return()=>{live=false;clearInterval(timer)}
  },[])
  async function donate(e:React.FormEvent) {
    e.preventDefault();setError('')
    const dollars=Number(amount), cents=Math.round(dollars*100)
    if(!Number.isFinite(dollars)||dollars<1||dollars>1000||Math.abs(dollars*100-cents)>0.00001){setError('Enter an amount from $1 to $1,000 with up to two decimal places.');return}
    setBusy(true)
    try {
      const {url}=await invoke<{url:string}>('create-tip',{amount:cents,publish,publicName:publish?name:'',message:publish?message:''})
      const target=new URL(url)
      if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')throw Error('Invalid checkout URL')
      window.location.assign(target.href)
    }catch(e){setError(e instanceof Error?e.message:'Unable to open checkout');setBusy(false)}
  }
  return <>
    <div className="page-heading legal-heading"><div className="eyebrow"><span className="eyeline"/> TIP JAR</div><h1>Buy the devs a coffee</h1><p>Support the people building Nexora Labs with an optional one-time tip.</p></div>
    <section className="tip-page-grid section">
      <form className="tip-page-card" onSubmit={donate}>
        <div className="tip-card-heading"><span className="tip-icon"><Coffee size={22}/></span><div><h2>Leave a tip</h2><p>Choose an amount in USD.</p></div></div>
        <div className="tip-presets">{[['☕',3,'Coffee'],['🍪',5,'Snack'],['🍜',10,'Lunch'],['🚀',25,'Generous']].map(([emoji,n,label])=>
          <button type="button" key={n} className={amount===String(n)?'active':''} onClick={()=>setAmount(String(n))}><span>{emoji}</span><strong>${n}</strong><small>{label}</small></button>)}</div>
        <label className="discount-field">Custom amount (USD)<input type="number" min="1" max="1000" step=".01" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label className="discount-field">Display name (optional)<input maxLength={32} value={name} onChange={e=>setName(e.target.value)} placeholder="Anonymous"/></label>
        <label className="discount-field">Message (optional)<textarea maxLength={240} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Say something nice"/></label>
        <label className="tip-consent"><input type="checkbox" checked={publish} onChange={e=>setPublish(e.target.checked)}/> Show my name, message and tip amount in the recent tips list</label>
        {error&&<p className="error-box" role="alert">{error}</p>}
        <button className="primary-link tip-submit" disabled={busy}><Heart size={16}/> {busy?'Opening checkout…':'Tip '+money(Math.round((Number(amount)||0)*100))} <ArrowRight size={16}/></button>
        <small className="tip-secure"><ShieldCheck size={14}/> Secure payment via Stripe</small>
      </form>
      <aside className="tip-feed">
        <div className="tip-stats"><div><strong>{feed?money(feed.total_cents):'—'}</strong><span>Total tipped</span></div><div><strong>{feed?feed.count:'—'}</strong><span>Tips received</span></div></div>
        <div className="tip-page-card"><h2><Sparkles size={18}/> Recent tips</h2>
          {feedError?<p role="alert">{feedError}</p>:!feed?<p>Loading tips…</p>:!feed.recent.length?<p>No public tips yet. Be the first to share one.</p>:
            feed.recent.map((t,i)=><div className="tip-entry" key={i}><div><strong>{t.name}</strong><b>{money(t.amount_cents)}</b></div>{t.message&&<p>{t.message}</p>}<small>{new Date(t.created_at).toLocaleDateString()}</small></div>)}
        </div>
        <div className="tip-page-card"><h2>Where it goes</h2><p>Tips help support development, maintenance and hosting for Nexora Labs.</p></div>
      </aside>
    </section>
  </>
}
