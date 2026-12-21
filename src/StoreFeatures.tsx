import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { Heart, Bell, X, Sparkles, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from './lib'

type Features = {
  userId: string | null; favorites: string[]; watching: string[]; points: number
  notices: { id: string; message: string; read: boolean }[]
  toggleFavorite: (id: string) => Promise<void>; toggleWatch: (id: string) => Promise<void>
  readNotice: (id: string) => Promise<void>; error: string
}
const Context = createContext<Features>(null!)
export const useFeatures = () => useContext(Context)
export function FeatureProvider({ children }: { children: React.ReactNode }) {
  const [userId,setUserId]=useState<string|null>(null), [favorites,setFavorites]=useState<string[]>([])
  const [watching,setWatching]=useState<string[]>([]), [points,setPoints]=useState(0)
  const [notices,setNotices]=useState<Features['notices']>([]), [error,setError]=useState('')
  useEffect(()=>{
    if(!supabase)return
    let live=true
    const apply=(id:string|null)=>{if(live)setUserId(id)}
    supabase.auth.getSession().then(({data})=>apply(data.session?.user.app_metadata.provider==='discord'?data.session.user.id:null))
    const sub=supabase.auth.onAuthStateChange((_e,s)=>apply(s?.user.app_metadata.provider==='discord'?s.user.id:null))
    return()=>{live=false;sub.data.subscription.unsubscribe()}
  },[])
  useEffect(()=>{
    setFavorites([]);setWatching([]);setPoints(0);setNotices([]);setError('')
    if(!userId||!supabase)return
    let live=true
    Promise.all([
      supabase.from('favorites').select('product_id').eq('user_id',userId),
      supabase.from('product_watches').select('product_id').eq('user_id',userId),
      supabase.from('points_ledger').select('points').eq('user_id',userId),
      supabase.from('notifications').select('id,message,read').eq('user_id',userId).order('created_at',{ascending:false}).limit(50)
    ]).then(([f,w,p,n])=>{
      if(!live)return
      const err=[f,w,p,n].find(r=>r.error)?.error
      if(err){setError('Store features are unavailable. Apply the latest database migration.');return}
      setFavorites((f.data||[]).map(x=>x.product_id));setWatching((w.data||[]).map(x=>x.product_id))
      setPoints((p.data||[]).reduce((s,x)=>s+x.points,0));setNotices(n.data||[])
    })
    return()=>{live=false}
  },[userId])
  useEffect(()=>{
    if(!userId||!supabase)return
    let live=true
    async function refresh(){
      const {data}=await supabase!.from('notifications').select('id,message,read').eq('user_id',userId!).order('created_at',{ascending:false}).limit(50)
      if(live&&data)setNotices(data)
    }
    const timer=setInterval(refresh,30000)
    return()=>{live=false;clearInterval(timer)}
  },[userId])
  const toggle=useCallback(async(table:'favorites'|'product_watches',id:string,values:string[],setter:React.Dispatch<React.SetStateAction<string[]>>)=>{
    if(!supabase||!userId)return
    setError('')
    const exists=values.includes(id)
    const result=exists?await supabase.from(table).delete().eq('user_id',userId).eq('product_id',id):await supabase.from(table).insert({user_id:userId,product_id:id})
    if(result.error){setError('Could not save your preference.');return}
    setter(v=>exists?v.filter(x=>x!==id):[...v,id])
  },[userId])
  async function readNotice(id:string){
    if(!supabase)return
    const {error}=await supabase.from('notifications').update({read:true}).eq('id',id)
    if(!error)setNotices(n=>n.map(x=>x.id===id?{...x,read:true}:x))
  }
  return <Context.Provider value={{userId,favorites,watching,points,notices,error,
    toggleFavorite:id=>toggle('favorites',id,favorites,setFavorites),
    toggleWatch:id=>toggle('product_watches',id,watching,setWatching),readNotice}}>
    {children}
  </Context.Provider>
}
export function FavoriteButton({id}:{id:string}) {
  const f=useFeatures(), active=f.favorites.includes(id)
  return <button className={'favorite-button'+(active?' active':'')} aria-label={active?'Remove from favorites':'Add to favorites'} aria-pressed={active}
    onClick={e=>{e.preventDefault();e.stopPropagation();void f.toggleFavorite(id)}}><Heart size={18} fill={active?'currentColor':'none'}/></button>
}
export function WatchButton({id}:{id:string}) {
  const f=useFeatures(), active=f.watching.includes(id)
  return <button className="secondary-feature" onClick={()=>void f.toggleWatch(id)} aria-pressed={active}><Bell size={16}/>{active?'Following updates':'Notify me of updates'}</button>
}
export function FeatureAccount() {
  const f=useFeatures()
  return <section className="feature-account">
    <div className="list-card"><Sparkles size={20}/><h3>Loyalty points</h3><strong className="points-value">{f.points}</strong><p>Earn 5 points per $1 paid. Points are currently for tracking rewards.</p></div>
    <div className="list-card"><h3><Bell size={18}/> Notifications</h3>{!f.notices.length?<p>No updates yet. Follow a product to receive updates here.</p>:f.notices.map(n=><div className="notice-row" key={n.id}><span>{n.message}</span>{!n.read&&<button onClick={()=>void f.readNotice(n.id)}>Mark read</button>}</div>)}</div>
  </section>
}
export function Onboarding() {
  const f=useFeatures(), [step,setStep]=useState(-1)
  useEffect(()=>{if(f.userId&&!localStorage.getItem('nexora-tour-'+f.userId))setStep(0);else setStep(-1)},[f.userId])
  function finish(){if(f.userId)localStorage.setItem('nexora-tour-'+f.userId,'done');setStep(-1)}
  const steps=[['Welcome to Nexora','Explore the catalog and discover digital products.'],['Save your favorites','Use the heart on any product to save it to your wishlist.'],['Track your purchases','Your library includes orders, points and product notifications.']]
  if(step<0)return null
  return <div className="overlay tour-overlay"><div className="tour-card" role="dialog" aria-modal="true" aria-label="Store introduction">
    <button className="icon-button tour-close" onClick={finish} aria-label="Close introduction"><X size={18}/></button>
    <div className="eyebrow">QUICK TOUR · {step+1} / {steps.length}</div><h2>{steps[step][0]}</h2><p>{steps[step][1]}</p>
    <div className="tour-progress">{steps.map((_,i)=><i key={i} className={i<=step?'active':''}/>)}</div>
    <button className="primary-link" onClick={()=>step===steps.length-1?finish():setStep(step+1)}>{step===steps.length-1?'Get started':'Next'} <ArrowRight size={16}/></button>
  </div></div>
}
