import { admin, cors, json } from '../_shared/common.ts'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const hash=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('')
function checked<T>(r:{data:T;error:unknown}):T { if(r.error) throw r.error; return r.data }
Deno.serve(async req=>{
 const headers=cors(req)
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return json({error:'Method not allowed'},405,headers)
 try {
  const db=admin(), token=req.headers.get('Authorization')?.replace(/^Bearer /i,'')
  if(!token)return json({error:'Sign in required'},401,headers)
  const {data:{user},error}=await db.auth.getUser(token)
  if(error||!user||user.app_metadata.provider!=='discord')return json({error:'Discord sign-in required'},401,headers)
  const staff=checked(await db.from('staff_users').select('user_id').eq('user_id',user.id).maybeSingle())
  if(!staff)return json({error:'Staff access required'},403,headers)
  const b=await req.json()
  if(b.action==='update-account'){
   if(!uuid.test(b.id)||typeof b.display_name!=='string'||b.display_name.trim().length>64||!['active','suspended'].includes(b.status))return json({error:'Invalid account fields'},400,headers)
   const {data:target,error:lookupError}=await db.auth.admin.getUserById(b.id)
   if(lookupError||!target.user||target.user.app_metadata.provider!=='discord')return json({error:'Discord account not found'},404,headers)
   const {data:targetStaff,error:staffError}=await db.from('staff_users').select('user_id').eq('user_id',b.id).maybeSingle()
   if(staffError)throw staffError
   if(targetStaff&&b.status==='suspended')return json({error:'Staff accounts cannot be suspended here'},400,headers)
   const suspended=!!target.user.banned_until&&Date.parse(target.user.banned_until)>Date.now()
   if(suspended!==(b.status==='suspended')){
    const {error}=await db.auth.admin.updateUserById(b.id,{ban_duration:b.status==='suspended'?'876000h':'none'})
    if(error)throw error
   }
   checked(await db.from('account_profiles').upsert({user_id:b.id,display_name:b.display_name.trim()||null,updated_at:new Date().toISOString()}))
   checked(await db.from('admin_audit').insert({actor_id:user.id,target_id:b.id,action:'update-account'}))
   return json({ok:true},200,headers)
  }
  if(b.action==='dashboard'){
   const [products,tickets,licenses,orders,discounts]=await Promise.all([
    db.from('products').select('*').order('created_at',{ascending:false}),
    db.from('support_tickets').select('*').order('updated_at',{ascending:false}).limit(100),
    db.from('licenses').select('id,product_id,owner_discord_id,active,expires_at,created_at').order('created_at',{ascending:false}).limit(100),
    db.from('orders').select('id,user_id,discord_id,status,total_cents,items,created_at').order('created_at',{ascending:false}).limit(100),
    db.from('discount_codes').select('code,percent,active,recipient_discord_id').order('created_at',{ascending:false}).limit(100)
   ])
   return json({products:checked(products),tickets:checked(tickets),licenses:checked(licenses),orders:checked(orders),discounts:checked(discounts)},200,headers)
  }
  if(b.action==='create-discount'){
   if(![5,10,15].includes(b.percent))return json({error:'Choose 5, 10 or 15 percent'},400,headers)
   const code='NEXORA-'+Array.from(crypto.getRandomValues(new Uint8Array(3)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
   checked(await db.from('discount_codes').insert({code,percent:b.percent}))
   return json({code},200,headers)
  }
  if(b.action==='revoke-discount'&&typeof b.code==='string'&&/^NEXORA-[A-Z0-9]{6}$/.test(b.code)){
   checked(await db.from('discount_codes').update({active:false}).eq('code',b.code))
   return json({ok:true},200,headers)
  }
  if(b.action==='issue-license'){
   if(!uuid.test(b.order_id)||!uuid.test(b.product_id))return json({error:'Invalid order or product'},400,headers)
   const o=checked(await db.from('orders').select('discord_id,items,status').eq('id',b.order_id).maybeSingle())
   if(!o||!['paid','delivered'].includes(o.status)||!o.items.some((i:{id:string})=>i.id===b.product_id))return json({error:'A paid order containing this product is required'},400,headers)
   const bytes=crypto.getRandomValues(new Uint8Array(24)), key='NXL-'+Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
   const expires=b.expires_at?new Date(b.expires_at):null
   if(expires&&(!Number.isFinite(expires.getTime())||expires.getTime()<=Date.now()))return json({error:'Invalid expiry'},400,headers)
   const license=checked(await db.from('licenses').insert({key_hash:await hash(key),owner_discord_id:o.discord_id,product_id:b.product_id,expires_at:expires?.toISOString()||null}).select('id').single())
   return json({id:license.id,key},200,headers)
  }
  if(b.action==='revoke-license'&&uuid.test(b.id)){
   checked(await db.from('licenses').update({active:false}).eq('id',b.id))
   return json({ok:true},200,headers)
  }
  return json({error:'Unknown action'},400,headers)
 }catch(e){console.error('Admin operation failed',e);return json({error:'Admin operation failed. Check the supplied fields and function logs.'},500,headers)}
})
