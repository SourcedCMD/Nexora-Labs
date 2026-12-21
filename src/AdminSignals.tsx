import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from './lib'

function routeLabel(path:string){
 if(/^\/products\/[^/]+$/.test(path))return '/products/:product'
 if(/^\/blog\/[^/]+$/.test(path))return '/blog/:post'
 if(path.startsWith('/legal/'))return '/legal'
 return ['/', '/products','/reviews','/status','/blog','/account','/orders','/wishlist','/tip-jar','/customer-tools'].includes(path)?path:null
}
export function useStoreTraffic(ready:boolean,userId?:string){
 const {pathname}=useLocation(), last=useRef('')
 useEffect(()=>{
  if(!ready||!supabase||navigator.doNotTrack==='1')return
  const path=routeLabel(pathname), key=pathname+'|'+(userId||'guest')
  if(!path||last.current===key)return
  last.current=key
  try {
   let session=sessionStorage.getItem('nexora-visit-session')
   if(!session){session=crypto.randomUUID();sessionStorage.setItem('nexora-visit-session',session)}
   void supabase.rpc('record_store_visit',{p_session:session,p_path:path})
  } catch { /* Storage or secure random unavailable in this browser. */ }
 },[ready,pathname,userId])
}
export function useDisplayName(userId?:string){
 const [name,setName]=useState<string|null>(null)
 useEffect(()=>{
  let live=true
  setName(null)
  if(userId&&supabase)void supabase.from('account_profiles').select('display_name').eq('user_id',userId).maybeSingle().then(({data})=>{if(live)setName(data?.display_name||null)})
  return()=>{live=false}
 },[userId])
 return name
}
