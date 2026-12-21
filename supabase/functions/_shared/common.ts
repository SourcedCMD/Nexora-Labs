import { createClient } from 'npm:@supabase/supabase-js@2'
function defaultKey(dictionary:string, legacy:string) {
 const raw=Deno.env.get(dictionary)
 if(raw) {
  try {const key=JSON.parse(raw).default;if(key)return String(key)} catch { /* Try the legacy key */ }
 }
 return Deno.env.get(legacy) || ''
}
export const publishableKey = () => defaultKey('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || ''
export const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, defaultKey('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'), {auth:{persistSession:false,autoRefreshToken:false}})
export function cors(req: Request) {
 const origin = req.headers.get('origin') || ''
 let allowed = ''
 try { allowed = new URL(Deno.env.get('SITE_URL') || '').origin } catch { /* No configured origin */ }
 return {'Access-Control-Allow-Origin':origin===allowed?origin:'null','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
}
export const json = (body:unknown,status=200,headers:Record<string,string>={}) => new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}})
