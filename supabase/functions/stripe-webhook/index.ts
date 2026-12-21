import Stripe from 'npm:stripe@17'
import { admin, json } from '../_shared/common.ts'
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'Method not allowed'},405)
 const stripe=new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!,{httpClient:Stripe.createFetchHttpClient()})
 let event:Stripe.Event
 try {event=await stripe.webhooks.constructEventAsync(await req.text(),req.headers.get('stripe-signature')||'',Deno.env.get('STRIPE_WEBHOOK_SECRET')!,undefined,Stripe.createSubtleCryptoProvider())}
 catch {return json({error:'Invalid signature'},400)}
 if(event.type==='checkout.session.expired'||event.type==='checkout.session.async_payment_failed'){
  const session=event.data.object as Stripe.Checkout.Session
  if(session.metadata?.order_id){
   const {error}=await admin().rpc('expire_store_order',{p_order:session.metadata.order_id,p_session:session.id})
   if(error)return json({error:'Expiration update failed'},500)
  }
 }
 if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
  const session=event.data.object as Stripe.Checkout.Session
  if(session.payment_status!=='paid')return json({received:true})
  if(session.metadata?.tip_id){
   if(session.currency!=='usd'||session.amount_total===null)return json({error:'Invalid tip'},400)
   const db=admin()
   const {data:tip,error}=await db.from('tips').select('amount_cents,stripe_session_id').eq('id',session.metadata.tip_id).single()
   if(error||!tip||tip.amount_cents!==session.amount_total||tip.stripe_session_id!==session.id)return json({error:'Tip mismatch'},400)
   const {error:updateError}=await db.from('tips').update({status:'paid'}).eq('id',session.metadata.tip_id)
   if(updateError)return json({error:'Tip confirmation failed'},500)
   return json({received:true})
  }
  if(!session.metadata?.order_id||session.currency!=='usd'||session.amount_total===null)return json({error:'Invalid session'},400)
  const {error}=await admin().rpc('confirm_payment',{p_order:session.metadata.order_id,p_session:session.id,p_amount:session.amount_total})
  if(error){console.error(error);return json({error:'Confirmation failed'},500)}
 }
 return json({received:true})
})
