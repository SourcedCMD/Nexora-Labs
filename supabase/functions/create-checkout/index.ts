import Stripe from 'npm:stripe@17'
import { admin, cors, json } from '../_shared/common.ts'
Deno.serve(async req=>{
 const headers=cors(req)
 if(req.method==='OPTIONS') return new Response(null,{headers})
 if(req.method!=='POST') return json({error:'Method not allowed'},405,headers)
 try {
  const db=admin()
  const token=req.headers.get('Authorization')?.replace(/^Bearer /i,'')
  if(!token) return json({error:'Sign in required'},401,headers)
  const {data:{user},error:authError}=await db.auth.getUser(token)
  if(authError||!user||user.app_metadata.provider!=='discord') return json({error:'Discord sign-in required'},401,headers)
  const discordId=String(user.identities?.find(i=>i.provider==='discord')?.identity_data?.sub || '')
  if(!/^\d{17,20}$/.test(discordId)) return json({error:'Discord identity unavailable'},400,headers)
  const {items,code,points=0}=await req.json()
  if(!Number.isSafeInteger(points)||points<0||points%100!==0) return json({error:'Use points in blocks of 100'},400,headers)
  if(!Array.isArray(items)||!items.length||items.length>20||items.some(i=>!i||typeof i.id!=='string'||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(i.id)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>10)||new Set(items.map(i=>i.id)).size!==items.length) return json({error:'Invalid cart'},400,headers)
  const {data:products,error}=await db.from('products').select('id,name,price_cents,active,is_demo').in('id',items.map(i=>i.id))
  if(error||!products||products.length!==items.length||products.some(p=>!p.active||p.is_demo)) return json({error:'Product unavailable or awaiting configuration'},400,headers)
  const {data:delivery}=await db.from('product_delivery').select('product_id').in('product_id',items.map(i=>i.id))
  if(delivery?.length!==items.length) return json({error:'Product delivery is not configured'},400,headers)
  let percent=0
  if(code){
   if(typeof code!=='string'||!/^[A-Z0-9_-]{1,40}$/.test(code)) return json({error:'Invalid discount code'},400,headers)
   const {data:discount,error:discountError}=await db.from('discount_codes').select('percent,active,expires_at,recipient_discord_id').eq('code',code).maybeSingle()
   if(discountError||!discount||!discount.active||(discount.recipient_discord_id&&discount.recipient_discord_id!==discordId)||(discount.expires_at&&new Date(discount.expires_at).getTime()<=Date.now())) return json({error:'Discount code is invalid or expired'},400,headers)
   percent=discount.percent
  }
  const lines=items.map(i=>{const p=products.find(p=>p.id===i.id)!;return {id:p.id,name:p.name,price_cents:Math.max(1,Math.round(p.price_cents*(100-percent)/100)),quantity:i.quantity}})
  const total=lines.reduce((s,i)=>s+i.price_cents*i.quantity,0)
  const site=Deno.env.get('SITE_URL')!.replace(/\/$/,'')
  const {data:order,error:insertError}=await db.rpc('create_store_order',{p_user:user.id,p_discord:discordId,p_items:lines,p_subtotal:total,p_points:points}).single()
  if(insertError||!order) return json({error:'Points unavailable or exceed the 50% limit. Check your balance.'},400,headers)
  const stripe=new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!,{httpClient:Stripe.createFetchHttpClient()})
  const stripeLines=points>0?[{quantity:1,price_data:{currency:'usd',unit_amount:order.total_cents,product_data:{name:'Nexora Labs order with loyalty points'}}}]:lines.map(i=>({quantity:i.quantity,price_data:{currency:'usd',unit_amount:i.price_cents,product_data:{name:i.name}}}))
  const session=await stripe.checkout.sessions.create({mode:'payment',line_items:stripeLines,success_url:site+'/checkout/success',cancel_url:site+'/products',metadata:{order_id:order.order_id}}, {idempotencyKey:order.order_id})
  const {error:updateError}=await db.from('orders').update({stripe_session_id:session.id}).eq('id',order.order_id)
  if(updateError) throw Error('Order update failed')
  return json({url:session.url},200,headers)
 }catch(e){console.error(e);return json({error:'Checkout unavailable. Please try again.'},500,headers)}
})
