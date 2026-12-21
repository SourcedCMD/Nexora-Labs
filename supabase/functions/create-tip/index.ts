import Stripe from 'npm:stripe@17'
import { admin, cors, json } from '../_shared/common.ts'
Deno.serve(async req=>{
 const headers=cors(req)
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return json({error:'Method not allowed'},405,headers)
 try {
  const db=admin(), token=req.headers.get('Authorization')?.replace(/^Bearer /i,'')
  if(!token)return json({error:'Sign in required'},401,headers)
  const {data:{user},error}=await db.auth.getUser(token)
  if(error||!user||user.app_metadata.provider!=='discord')return json({error:'Discord sign-in required'},401,headers)
  const {amount,publish,publicName,message}=await req.json()
  if(!Number.isInteger(amount)||amount<100||amount>100000)return json({error:'Tip must be between $1 and $1,000'},400,headers)
  if((publicName!==undefined&&typeof publicName!=='string')||(message!==undefined&&typeof message!=='string'))return json({error:'Invalid tip details'},400,headers)
  const show=publish===true
  const name=show?(publicName||'').trim().slice(0,32):null
  const note=show?(message||'').trim().slice(0,240):null
  const {data:tip,error:insertError}=await db.from('tips').insert({user_id:user.id,amount_cents:amount,publish:show,public_name:name,public_message:note}).select('id').single()
  if(insertError||!tip)throw Error('Tip creation failed')
  const stripe=new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!,{httpClient:Stripe.createFetchHttpClient()})
  const site=Deno.env.get('SITE_URL')!.replace(/\/$/,'')
  const session=await stripe.checkout.sessions.create({mode:'payment',line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:amount,product_data:{name:'Nexora Labs developer tip'}}}],success_url:site+'/tip/success',cancel_url:site+'/',metadata:{tip_id:tip.id}},{idempotencyKey:tip.id})
  const {error:updateError}=await db.from('tips').update({stripe_session_id:session.id}).eq('id',tip.id)
  if(updateError)throw updateError
  return json({url:session.url},200,headers)
 }catch(e){console.error(e);return json({error:'Tip checkout is unavailable. Please try again.'},500,headers)}
})
