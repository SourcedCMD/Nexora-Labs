import { createHash } from 'node:crypto'
import { account, db, checked } from '../services/database.mjs'
import { date, usd, safe } from '../services/format.mjs'
const linkAccount=async id=>await account(id)
export const accountCommands={
  async ticket(i) {
    const a=await linkAccount(i.user.id)
    if(!a)return 'Sign in on the website first.'
    const id=checked(await db.rpc('bot_ticket_create_categorized',{p_user:a.user_id,p_subject:i.options.getString('subject',true),p_body:i.options.getString('message',true),p_category:i.options.getString('category')||'general'}))
    return 'Support ticket opened: '+id
  },
  async tickets(i) {
    const a=await linkAccount(i.user.id)
    if(!a)return 'Sign in on the website first.'
    const staff=checked(await db.from('staff_users').select('user_id').eq('user_id',a.user_id).maybeSingle())
    let query=db.from('support_tickets').select('id,subject,status').order('updated_at',{ascending:false}).limit(10)
    if(!staff)query=query.eq('user_id',a.user_id)
    const rows=checked(await query)
    return rows.length?rows.map(t=>safe(t.subject)+' · '+t.status+'\n'+t.id).join('\n\n'):'No tickets yet.'
  },
  async 'ticket-read'(i) {
    const a=await linkAccount(i.user.id)
    if(!a)return 'Sign in on the website first.'
    const id=i.options.getString('ticket',true)
    if(!/^[0-9a-f-]{36}$/i.test(id))return 'Enter a valid ticket UUID.'
    const staff=checked(await db.from('staff_users').select('user_id').eq('user_id',a.user_id).maybeSingle())
    const ticket=checked(await db.from('support_tickets').select('user_id,subject,status').eq('id',id).maybeSingle())
    if(!ticket||(!staff&&ticket.user_id!==a.user_id))return 'Ticket unavailable.'
    const messages=checked(await db.from('ticket_messages').select('body,author_id').eq('ticket_id',id).order('created_at',{ascending:false}).limit(5))
    return safe(ticket.subject)+' · '+ticket.status+'\n'+messages.reverse().map(m=>(m.author_id===ticket.user_id?'Customer':'Support')+': '+String(m.body).replace(/[`*_~|<>]/g,'')).join('\n').slice(0,1700)
  },
  async 'ticket-reply'(i) {
    const a=await linkAccount(i.user.id)
    if(!a)return 'Sign in on the website first.'
    const id=i.options.getString('ticket',true)
    if(!/^[0-9a-f-]{36}$/i.test(id))return 'Enter a valid ticket UUID.'
    try {checked(await db.rpc('bot_ticket_reply',{p_user:a.user_id,p_ticket:id,p_body:i.options.getString('message',true)}))}
    catch{return 'Ticket unavailable or closed. Staff must be registered in the website admin list.'}
    return 'Reply added to the shared ticket.'
  },
  async profile(i) {
    const a=await linkAccount(i.user.id)
    return a?'Nexora account for '+safe(i.user.username)+'\nMember since '+date(a.created_at):'Sign in with Discord on the Nexora website to create your account.'
  },
  async orders(i) {
    const a=await linkAccount(i.user.id)
    if(!a)return 'Sign in on the website first.'
    const rows=checked(await db.from('orders').select('id,created_at,total_cents,status,items').eq('user_id',a.user_id).order('created_at',{ascending:false}).limit(5))
    if(!rows.length)return 'No orders yet.'
    return rows.map(o=>date(o.created_at)+' · '+o.status+' · '+usd(o.total_cents)+'\n'+o.items.map(x=>safe(x.name)+' × '+x.quantity).join(', ')+'\nOrder '+o.id).join('\n\n').slice(0,1900)
  },
  async balance(i) {
    const a=await linkAccount(i.user.id)
    if(!a)return 'Sign in on the website first.'
    const points=checked(await db.rpc('bot_points_balance',{p_user_id:a.user_id}))
    return 'Your loyalty balance is **'+points+' points**.'
  },
  async license(i) {
    const key=i.options.getString('key',true)
    const hash=createHash('sha256').update(key).digest('hex')
    const row=checked(await db.from('licenses').select('active,expires_at,product_id').eq('key_hash',hash).eq('owner_discord_id',i.user.id).maybeSingle())
    if(!row||!row.active||(row.expires_at&&Date.parse(row.expires_at)<=Date.now()))return 'License is invalid, inactive, expired, or belongs to another account.'
    const product=checked(await db.from('products').select('name').eq('id',row.product_id).maybeSingle())
    return 'License valid · '+safe(product?.name||'Product')+' · '+(row.expires_at?'Expires '+date(row.expires_at):'No expiry')
  }
}
