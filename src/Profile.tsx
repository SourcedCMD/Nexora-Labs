import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { UserRound, Package, Wallet, Sparkles, Heart, Bell, ArrowRight, ShieldCheck } from 'lucide-react'
import { supabase, money, type Order } from './lib'
import { useFeatures } from './StoreFeatures'
import { useDisplayName } from './AdminSignals'
import { RewardsLicenses } from './CustomerTools'

export function Profile({session}:{session:Session}) {
  const f=useFeatures(), user=session.user
  const displayName=useDisplayName(user.id)
  const name=displayName || user.user_metadata?.full_name || user.user_metadata?.name || 'Discord member'
  const avatar=typeof user.user_metadata?.avatar_url==='string'&&user.user_metadata.avatar_url.startsWith('https://')?user.user_metadata.avatar_url:null
  const [stats,setStats]=useState<{order_count:number;lifetime_spend:number;points:number}|null>(null)
  const [orders,setOrders]=useState<Order[]>([]),[error,setError]=useState(''),[balance,setBalance]=useState<number|null>(null)
  useEffect(()=>{
    if(!supabase)return
    let live=true
    Promise.all([
      supabase.rpc('my_profile_stats').single(),
      supabase.from('orders').select('id,created_at,total_cents,status,items').order('created_at',{ascending:false}).limit(5)
    ]).then(([s,o])=>{
      if(!live)return
      if(s.error||o.error){setError('Profile statistics are unavailable. Check the latest database migration.');return}
      setStats(s.data as typeof stats);setOrders((o.data||[]) as Order[])
    })
    supabase.rpc('my_loyalty_balance').then(({data})=>{if(live&&data!==null)setBalance(Number(data))})
    return()=>{live=false}
  },[user.id])
  const points=Number(stats?.points||0)
  const tiers=[{name:'Bronze',min:0},{name:'Silver',min:500},{name:'Gold',min:1500},{name:'Platinum',min:4000},{name:'Diamond',min:10000}]
  const tierIndex=tiers.reduce((n,t,i)=>points>=t.min?i:n,0), next=tiers[tierIndex+1]
  const progress=next?Math.min(100,100*(points-tiers[tierIndex].min)/(next.min-tiers[tierIndex].min)):100
  const metrics=[
    {icon:Wallet,label:'Available points',value:balance!==null?balance.toLocaleString():'—'},
    {icon:Package,label:'Paid orders',value:stats?Number(stats.order_count).toLocaleString():'—'},
    {icon:Sparkles,label:'Lifetime spend',value:stats?money(Number(stats.lifetime_spend)):'—'},
    {icon:Heart,label:'Favorites',value:f.favorites.length}
  ]
  return <section className="profile-page">
    <div className="profile-banner"><div className="profile-avatar">{avatar?<img src={avatar} alt="Discord avatar" onError={e=>{e.currentTarget.style.display='none'}}/>:<UserRound size={34}/>}</div>
      <div><div className="eyebrow"><span className="eyeline"/> YOUR NEXORA ACCOUNT</div><h1>Welcome back, {name}</h1>
        <p><ShieldCheck size={15}/> Discord connected · Member since {new Date(user.created_at).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</p></div>
    </div>
    {error&&<p className="error-box" role="alert">{error}</p>}
    <div className="profile-metrics">{metrics.map(({icon:Icon,label,value})=><div className="profile-metric" key={label}><span><Icon size={19}/></span><small>{label}</small><strong>{value}</strong></div>)}</div>
    <div className="profile-columns">
      <div className="profile-panel"><div className="section-title"><h2>Recent orders</h2><Link className="text-link" to="/orders">All orders <ArrowRight size={15}/></Link></div>
        {!stats&&!error?<p>Loading orders…</p>:!orders.length?<div className="profile-empty"><Package size={28}/><h3>No orders yet</h3><p>Your purchases will appear here.</p><Link className="primary-link" to="/products">Browse products <ArrowRight size={15}/></Link></div>:
          orders.map(o=><div className="profile-order" key={o.id}><div><strong>{o.items.map(i=>i.name+' × '+i.quantity).join(', ')}</strong><p>{new Date(o.created_at).toLocaleDateString()} · {o.status}</p></div><strong>{money(o.total_cents)}</strong></div>)}
      </div>
      <div className="profile-side">
        <div className="profile-panel"><div className="eyebrow">LOYALTY TIER</div><h2 className="tier-name">{tiers[tierIndex].name}</h2>
          <p>{next?next.min-points+' points to '+next.name:'Highest tier reached'}</p><div className="tier-track"><i style={{width:progress+'%'}}/></div>
          <small>Earn 5 points per $1 paid.</small>
        </div>
        <div className="profile-panel"><h2><Bell size={18}/> Notifications</h2>
          {!f.notices.length?<p>No product updates yet.</p>:f.notices.slice(0,5).map(n=><div className="notice-row" key={n.id}><span>{n.message}</span>{!n.read&&<button onClick={()=>void f.readNotice(n.id)}>Mark read</button>}</div>)}
        </div>
        <RewardsLicenses/>
        <Link className="profile-quick" to="/customer-tools">Support tickets <ArrowRight size={16}/></Link>
        <Link className="profile-quick" to="/wishlist"><Heart size={18}/> Your wishlist <ArrowRight size={16}/></Link>
      </div>
    </div>
  </section>
}
