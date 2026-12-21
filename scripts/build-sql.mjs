import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const names=['001_store.sql','002_store_features.sql','003_tips_status.sql','004_personal_discounts.sql','005_bot_commands.sql','006_profiles_tip_feed.sql','007_customer_operations.sql','008_admin_insights.sql','009_remove_redelivery.sql','010_support_workspace.sql']
const parts=[]
for(const name of names) {
  let sql=(await readFile(join(root,'supabase','migrations',name),'utf8')).replace(/\r/g,'').trim()
  sql=sql.replace(/^create table public\./gm,'create table if not exists public.')
    .replace(/\badd column (?!if not exists)/g,'add column if not exists ')
    .replace(/^create policy (\w+) on (public\.\w+)/gm,(_,n,t)=>'drop policy if exists '+n+' on '+t+';\ncreate policy '+n+' on '+t)
    .replace(/^create trigger (\w+).*? on (public\.\w+)/gm,(m,n,t)=>'drop trigger if exists '+n+' on '+t+';\n'+m)
    .replace(/^create index (\w+)/gm,'create index if not exists $1')
  if(name.startsWith('001'))sql=sql.replace(/;\s*$/,' on conflict (slug) do nothing;')
  parts.push('-- '+name+'\n'+sql)
}
await writeFile(join(root,'supabase','sql-editor.sql'),
  '-- Nexora Labs Supabase SQL Editor setup\n-- Additive for fresh projects or the supplied migration schema. Back up existing data first.\nbegin;\n\n'+parts.join('\n\n')+'\n\ncommit;\n')
console.log('Generated supabase/sql-editor.sql')
