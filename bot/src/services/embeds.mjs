import { EmbedBuilder } from 'discord.js'
import { config } from '../config.mjs'

const titles={
 website:'Nexora Labs website',profile:'Account profile',orders:'Recent orders',
 balance:'Loyalty balance',products:'Product catalog',status:'Live service status',
 license:'License verification',support:'Nexora support',ticket:'Support ticket',
 tickets:'Support tickets','ticket-read':'Ticket details','ticket-reply':'Ticket reply',
 redeem:'Discount verification',discount:'Personal discount',revoke:'Discount revocation',
 discounts:'Issued discounts',announce:'Announcement'
}
// Discord rejects local URLs and hostnames containing underscores.
function discordUrl(value) {
 try {
  const url=new URL(value)
  if(url.protocol!=='https:'||!url.hostname.includes('.')||
   !url.hostname.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)))return null
  return url.href
 }catch{return null}
}
export function commandEmbed(command,content,{privateNotice=false,error=false}={}) {
 const embed=new EmbedBuilder().setColor(error?0xe06b72:0x3589ff)
  .setTitle(titles[command]||'Nexora Labs')
  .setDescription(String(content||'Request completed.').slice(0,4096))
  .setTimestamp()
  .setFooter({text:privateNotice?'Nexora Labs · Private details': 'Nexora Labs'})
 const url=discordUrl(config.website)
 if(url)embed.setURL(url)
 return embed
}

const names={storefront:'Storefront',database:'Catalog database',authentication:'Discord authentication',
 payments:'Checkout & payments',delivery:'Discord delivery bot',licensing:'License server',support:'Discord support'}
const icons={operational:'🟢',degraded:'🟠',unknown:'⚪'}
export function statusEmbed(snapshot) {
 const checks=Array.isArray(snapshot?.checks)?snapshot.checks:[]
 const allGood=checks.length===Object.keys(names).length&&checks.every(c=>c.state==='operational')
 const degraded=checks.some(c=>c.state==='degraded')
 const embed=new EmbedBuilder().setColor(allGood?0x2ecc71:degraded?0xf0a342:0x718096)
  .setTitle('Nexora Labs — Live service status')
  .setDescription(allGood?'🟢 All systems operational':degraded?'🟠 Service disruption detected':'⚪ Monitoring data incomplete')
  .setTimestamp()
 const url=discordUrl(new URL('/status',config.website).href)
 if(url)embed.setURL(url)
 for(const [key,name] of Object.entries(names)){
  const state=checks.find(c=>c.service===key)?.state
  const valid=Object.hasOwn(icons,state)?state:'unknown'
  embed.addFields({name,value:icons[valid]+' '+valid[0].toUpperCase()+valid.slice(1),inline:true})
 }
 return embed.setFooter({text:'Nexora Labs · Refreshes every 30 seconds for 10 minutes'})
}
