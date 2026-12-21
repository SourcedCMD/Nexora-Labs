import { config } from '../config.mjs'
import { db, checked } from '../services/database.mjs'
import { findDiscount, usable } from '../services/discounts.mjs'
import { usd, safe } from '../services/format.mjs'
export const storeCommands={
  website:async()=> 'Nexora Labs: '+config.website,
  support:async()=> 'Nexora support: '+config.support,
  async products() {
    const rows=checked(await db.from('products').select('name,slug,price_cents,is_demo').eq('active',true).order('created_at').limit(10))
    if(!rows.length)return 'No products are currently available. '+config.website
    return rows.map(p=>'**'+safe(p.name)+'** · '+usd(p.price_cents)+(p.is_demo?' · Sample':'')+'\n'+new URL('products/'+encodeURIComponent(p.slug),config.website.replace(/\/?$/,'/')).href).join('\n\n').slice(0,1950)
  },
  async status() {
    const rows=checked(await db.from('service_checks').select('service,state,checked_at').order('checked_at',{ascending:false}).limit(100))
    const latest=new Map()
    for(const row of rows)if(!latest.has(row.service))latest.set(row.service,row)
    if(!latest.size)return 'No recorded health checks yet. '+config.website
    return [...latest.values()].map(r=>safe(r.service)+' · '+(Date.now()-Date.parse(r.checked_at)>90000?'stale':r.state)).join('\n')
  },
  async redeem(i) {
    const row=await findDiscount(i.options.getString('code',true))
    return usable(row,i.user.id)?'Valid discount · **'+row.percent+'% off**. Enter it at website checkout.':'This code is invalid, expired, or unavailable to your account.'
  }
}
