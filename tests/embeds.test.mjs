import test from 'node:test'
import assert from 'node:assert/strict'

Object.assign(process.env,{
 DISCORD_BOT_TOKEN:'test',DISCORD_GUILD_ID:'123456789012345678',
 SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test',
 WEBSITE_URL:'https://example.com'
})
const {commandEmbed,statusEmbed}=await import('../bot/src/services/embeds.mjs')

test('command responses render as branded embeds',()=>{
 const embed=commandEmbed('orders','Private order information',{privateNotice:true}).toJSON()
 assert.equal(embed.title,'Recent orders')
 assert.match(embed.footer.text,/Private/)
 assert.equal(embed.url,'https://example.com/')
})

test('status embed displays missing checks as unknown',()=>{
 const embed=statusEmbed({checks:[{service:'database',state:'degraded'}]}).toJSON()
 assert.equal(embed.fields.length,7)
 assert.match(embed.description,/disruption/)
 assert.match(embed.fields.find(f=>f.name==='Catalog database').value,/Degraded/)
 assert.match(embed.fields.find(f=>f.name==='Storefront').value,/Unknown/)
 assert.equal(embed.url,'https://example.com/status')
})
