import { readFile, writeFile } from 'node:fs/promises'
const source=await readFile('.env.example','utf8')
const keys=['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET']
const values={}
for(const key of keys) {
  const line=source.split(/\r?\n/).find(l=>new RegExp('^\\s*#?\\s*'+key+'\\s*=').test(l))
  if(!line)throw Error('Missing '+key)
  const value=line.slice(line.indexOf('=')+1).trim().replace(/^["']|["']$/g,'')
  const valid=key==='STRIPE_SECRET_KEY'?/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(value):/^whsec_[A-Za-z0-9]+$/.test(value)
  if(!valid)throw Error('Invalid format for '+key)
  values[key]=value
}
await writeFile('.env.stripe.local',keys.map(k=>k+'='+values[k]).join('\n')+'\n',{mode:0o600})
console.log('Prepared private Stripe environment file.')
