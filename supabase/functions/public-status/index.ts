import { admin, json } from '../_shared/common.ts'

const services=['storefront','database','authentication','payments','delivery','licensing','support']
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Cache-Control':'no-store'}

// Return only public service health. The scheduled monitor performs the probes.
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405,headers)
 try {
  const db=admin()
  const checks=await Promise.all(services.map(async service=>{
   const {data,error}=await db.from('service_checks').select('state,checked_at')
    .eq('service',service).order('checked_at',{ascending:false}).limit(1).maybeSingle()
   if(error)throw error
   const fresh=data && Date.now()-Date.parse(data.checked_at)<=90000
   return {service,state:fresh?data.state:'unknown',checked_at:data?.checked_at||null}
  }))
  return json({generated_at:new Date().toISOString(),checks},200,headers)
 } catch(e){console.error('Public status unavailable',e);return json({error:'Status unavailable'},503,headers)}
})
