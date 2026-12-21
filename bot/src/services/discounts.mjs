import { randomInt } from 'node:crypto'
import { db, checked } from './database.mjs'
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
export const normalizeCode = code => code.trim().toUpperCase()
export const usable = (row,id) => !!row && row.active && (!row.recipient_discord_id || row.recipient_discord_id===id) && (!row.expires_at || Date.parse(row.expires_at)>Date.now())
export async function issueDiscount(recipient,percent,issuer) {
  for(let i=0;i<10;i++) {
    const code='NEXORA-'+Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
    const result=await db.from('discount_codes').insert({code,percent,active:true,recipient_discord_id:recipient,issued_by_discord_id:issuer})
    if(!result.error)return code
    if(result.error.code!=='23505')throw result.error
  }
  throw Error('Could not generate a unique code')
}
export async function findDiscount(code) {
  return checked(await db.from('discount_codes').select('*').eq('code',normalizeCode(code)).maybeSingle())
}
