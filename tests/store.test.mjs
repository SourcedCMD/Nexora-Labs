import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('Discord commands have unique names and customer operations are registered',async()=>{
 Object.assign(process.env,{
  DISCORD_BOT_TOKEN:'test',DISCORD_GUILD_ID:'123456789012345678',
  SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test',
  WEBSITE_URL:'https://example.com'
 })
 const {definitions,handlers}=await import('../bot/src/commands/index.mjs')
 const commands=definitions.map(c=>c.toJSON().name)
 assert.equal(new Set(commands).size,commands.length)
 for(const name of ['ticket','tickets','ticket-read','ticket-reply','balance','license']){
  assert.ok(commands.includes(name),name)
  assert.equal(typeof handlers[name],'function')
 }
 assert.ok(!commands.includes('redeliver'))
})
test('SQL editor bundle includes customer operations and transaction',async()=>{
 const sql=await readFile(new URL('../supabase/sql-editor.sql',import.meta.url),'utf8')
 for(const text of ['begin;','create_store_order','is_store_staff','create_support_ticket','my_loyalty_balance','my_licenses','admin_store_insights','admin_store_accounts','create_categorized_support_ticket','mark_support_ticket_read','bot_ticket_create_categorized','drop function if exists public.request_redelivery','commit;'])assert.ok(sql.includes(text),text)
})
test('Environment examples contain no server credentials',async()=>{
 for(const file of ['../.env.example','../bot/.env.example']){
  const text=await readFile(new URL(file,import.meta.url),'utf8')
  const secretPattern=/sk_(live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9]{16,}|[A-Za-z0-9_-]{23,30}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{25,}/
  assert.equal(secretPattern.test(text),false,file+' contains a server credential')
  for(const token of text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)||[]){
   let payload
   try{payload=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString())}catch{continue}
   assert.equal(payload.role==='service_role',false,file+' contains a service role key')
  }
 }
})
