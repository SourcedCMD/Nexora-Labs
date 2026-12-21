import { json } from '../_shared/common.ts'
import { collectStatus } from '../_shared/monitoring.ts'
async function matches(a:string,b:string) {
 const enc=new TextEncoder()
 const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))])
 const p=new Uint8Array(x),q=new Uint8Array(y)
 let diff=0
 for(let i=0;i<p.length;i++)diff|=p[i]^q[i]
 return diff===0
}
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'Method not allowed'},405)
 const expected=Deno.env.get('MONITOR_TOKEN'), supplied=req.headers.get('x-monitor-token')||''
 if(!expected||!supplied||!await matches(expected,supplied))return json({error:'Unauthorized'},401)
 try {const snapshot=await collectStatus();return json(snapshot)}
 catch(e){console.error(e);return json({error:'Monitoring failed'},500)}
})
