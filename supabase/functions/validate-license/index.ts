import { admin, json } from '../_shared/common.ts'

// A license key is a bearer credential. Never log it or return its owner.
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'Method not allowed'},405)
 try{
  const raw=await req.text()
  if(raw.length>1024)return json({valid:false},400)
  const {key,product}=JSON.parse(raw)
  if(typeof key!=='string'||!/^NXL-[A-F0-9]{48}$/.test(key)||typeof product!=='string'||!/^[a-z0-9-]{1,100}$/.test(product))return json({valid:false})
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))),b=>b.toString(16).padStart(2,'0')).join('')
  const db=admin()
  const {data:l,error}=await db.from('licenses').select('active,expires_at,products!inner(slug)').eq('key_hash',hash).eq('products.slug',product).maybeSingle()
  if(error)return json({error:'License service unavailable'},503)
  const valid=!!l&&l.active&&(!l.expires_at||Date.parse(l.expires_at)>Date.now())
  return json(valid?{valid:true,expires_at:l!.expires_at}:{valid:false})
 }catch{return json({valid:false},400)}
})
