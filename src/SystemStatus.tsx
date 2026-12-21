import React, { useEffect, useState } from 'react'
import { Activity, CircleCheck, CircleHelp, AlertCircle } from 'lucide-react'
import { invoke } from './lib'

type State = 'operational' | 'degraded' | 'unknown'
type Check = { service: string; state: State; checked_at: string | null }
const services:Record<string,[string,string]>={
 storefront:['Storefront','Storefront access'],
 database:['Catalog database','Supabase product storage'],
 authentication:['Discord authentication','Account sign-in'],
 payments:['Checkout & payments','Stripe payments'],
 delivery:['Discord delivery bot','Product delivery'],
 licensing:['Licence server','Licence validation'],
 support:['Discord support','Community support']
}

export function SystemStatus() {
 const [checks,setChecks]=useState<Check[]>([])
 const [updated,setUpdated]=useState<string|null>(null)
 const [error,setError]=useState(false)
 useEffect(()=>{
  let active=true
  async function refresh(){
   try {
    const data=await invoke<{checks:Check[]}>('public-status',{})
    if(active){setChecks(data.checks);setUpdated(new Date().toISOString());setError(false)}
   } catch {if(active){setChecks([]);setError(true)}}
  }
  void refresh()
  const timer=setInterval(()=>void refresh(),30000)
  return()=>{active=false;clearInterval(timer)}
 },[])
 const allGood=checks.length===Object.keys(services).length && checks.every(c=>c.state==='operational')
 const degraded=checks.some(c=>c.state==='degraded')
 const Icon=allGood?CircleCheck:degraded?AlertCircle:CircleHelp
 return <>
  <div className="page-heading status-heading"><div className="eyebrow"><span className="eyeline"/> SYSTEM STATUS</div><h1>Service status</h1><p>Live service overview for Nexora Labs.</p></div>
  <section className="section status-list" aria-label="Service health">
   <div className={'status-summary'+(allGood?' status-healthy':'')}><Icon size={24}/><div><h2>{allGood?'All systems operational':degraded?'Service disruption detected':error?'Monitoring unavailable':'Awaiting complete health checks'}</h2><p>{updated?'Refreshed '+new Date(updated).toLocaleTimeString():'No current snapshot'}</p></div><span className="refresh-tag">Every 30s</span></div>
   {error&&<p className="error-box" role="status">Unable to retrieve monitoring data. Retrying automatically.</p>}
   {Object.entries(services).map(([key,[name,description]])=>{
    const check=checks.find(c=>c.service===key)
    const state=check?.state||'unknown'
    return <div className="service-card" key={key}><div className="service-title"><div><h3>{name}</h3><p>{description}</p></div><span className={'state-pill '+state}><Activity size={12}/> {state}</span></div></div>
   })}
  </section>
 </>
}
