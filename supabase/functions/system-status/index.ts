import { admin, cors, json } from '../_shared/common.ts'
import { collectStatus } from '../_shared/monitoring.ts'
Deno.serve(async req=>{
 const headers=cors(req)
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return json({error:'Method not allowed'},405,headers)
 try {
  const token=req.headers.get('Authorization')?.replace(/^Bearer /i,'')
  if(!token)return json({error:'Sign in required'},401,headers)
  const {data:{user},error}=await admin().auth.getUser(token)
  if(error||!user||user.app_metadata.provider!=='discord')return json({error:'Discord sign-in required'},401,headers)
  const snapshot=await collectStatus()
  const {data:history,error:historyError}=await admin().rpc('daily_service_history')
  if(historyError)throw historyError
  return json({...snapshot,history:history||[]},200,headers)
 }catch(e){console.error(e);return json({error:'Status checks unavailable'},500,headers)}
})
