import { db, checked } from './database.mjs'
export async function getStatus() {
 return checked(await db.functions.invoke('public-status',{body:{}}))
}
