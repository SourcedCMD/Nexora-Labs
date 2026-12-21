import React from 'react'
import { Activity, CircleCheck } from 'lucide-react'

const services:Record<string,[string,string]>={
  database:['Catalog database','Supabase product storage'],
  authentication:['Discord authentication','Account sign-in'],
  payments:['Checkout & payments','Stripe payments'],
  delivery:['Discord delivery bot','Product delivery'],
  licensing:['Licence server','Licence validation'],
  support:['Discord support','Community support']
}

export function SystemStatus() {
  return <>
    <div className="page-heading status-heading"><div className="eyebrow"><span className="eyeline"/> SYSTEM STATUS</div><h1>Service status</h1><p>Service overview for Nexora Labs.</p></div>
    <section className="section status-list">
      <div className="status-summary status-display"><CircleCheck size={24}/><div><h2>All systems online</h2><p>Display mode · simulated indicators</p></div><span className="refresh-tag">Display mode</span></div>
      <div className="service-card"><div className="service-title"><div><h3>Storefront</h3><p>Storefront access</p></div><span className="state-pill operational">Online</span></div></div>
      {Object.entries(services).map(([key,[name,description]])=><div className="service-card" key={key}>
        <div className="service-title"><div><h3>{name}</h3><p>{description}</p></div><span className="state-pill operational"><Activity size={12}/> Online</span></div>
      </div>)}
    </section>
  </>
}
