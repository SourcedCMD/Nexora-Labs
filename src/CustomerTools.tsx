import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './lib'
import { SupportDesk } from './SupportDesk'
export { SupportDesk } from './SupportDesk'
type License={id:string;product_name:string;active:boolean;expires_at:string|null}
export function RewardsLicenses() {
 const [balance,setBalance]=useState<number|null>(null),[licenses,setLicenses]=useState<License[]>([]),[error,setError]=useState('')
 useEffect(()=>{if(!supabase)return;Promise.all([supabase.rpc('my_loyalty_balance'),supabase.rpc('my_licenses')]).then(([b,l])=>{if(b.error||l.error){setError('Customer tools unavailable. Check the database migration.');return}setBalance(Number(b.data));setLicenses(l.data||[])})},[])
 return <section className="profile-panel ops-panel"><h2>Rewards & licenses</h2><p>Available balance · {balance??'—'} points</p><p>Redeem 100 points for $1 in your cart, up to 50% of the discounted subtotal.</p>
  {!licenses.length?<p>No licenses issued yet.</p>:licenses.map(l=><div className="notice-row" key={l.id}><strong>{l.product_name}</strong><span>{l.active&&(!l.expires_at||Date.parse(l.expires_at)>Date.now())?'Active':'Inactive'}</span></div>)}
  {error&&<p className="error-box" role="alert">{error}</p>}</section>
}
export function CustomerTools() {
 return <div className="ops-stack"><SupportDesk/><Link className="text-link" to="/account">Back to account</Link></div>
}
