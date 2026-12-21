import { Client, GatewayIntentBits, MessageFlags, PermissionFlagsBits } from 'discord.js'
import { config } from './config.mjs'
import { definitions, handlers } from './commands/index.mjs'
import { commandEmbed, statusEmbed } from './services/embeds.mjs'

const client=new Client({intents:[GatewayIntentBits.Guilds]})
const staff=new Set(['discount','revoke','discounts','announce'])
// Keep account, ticket and credential information visible only to the caller.
const privateCommands=new Set(['profile','orders','balance','license','ticket','tickets','ticket-read','ticket-reply','redeem','discount','revoke','discounts'])
const publicReply=embed=>({embeds:[embed],allowedMentions:{parse:[]}})
client.once('clientReady',async()=>{
 try {
  const guild=await client.guilds.fetch(config.guildId)
  const existing=await guild.commands.fetch()
  const retired=existing.find(command=>command.name==='redeliver')
  if(retired)await guild.commands.delete(retired.id)
  for(const command of definitions)await guild.commands.create(command.toJSON())
  console.log('Nexora commands registered in '+guild.name)
 } catch(error){console.error('Command registration failed:',error.message)}
})
function refreshStatus(interaction) {
 const expires=Date.now()+10*60*1000
 const timer=setInterval(async()=>{
  if(Date.now()>=expires){clearInterval(timer);return}
  try{await interaction.editReply(publicReply(statusEmbed(await handlers.status())))}
  catch(error){console.error('Status refresh stopped:',error.message);clearInterval(timer)}
 },30000)
 timer.unref()
}
client.on('interactionCreate',async i=>{
 if(!i.isChatInputCommand()||i.guildId!==config.guildId||!handlers[i.commandName])return
 const name=i.commandName
 try {
  await i.deferReply()
  if(staff.has(name)&&!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
   await i.editReply(publicReply(commandEmbed(name,'Manage Server permission is required.',{error:true})));return
  }
  if(name==='status'){
   await i.editReply(publicReply(statusEmbed(await handlers.status())))
   refreshStatus(i)
   return
  }
  const content=await handlers[name](i)
  if(privateCommands.has(name)){
   await i.editReply(publicReply(commandEmbed(name,'Your response is available privately to the requester.',{privateNotice:true})))
   await i.followUp({...publicReply(commandEmbed(name,content,{privateNotice:true})),flags:MessageFlags.Ephemeral})
  }else{
   await i.editReply(publicReply(commandEmbed(name,content)))
  }
 }catch(error){
  console.error('Command failed:',name,error.message)
  const reply=publicReply(commandEmbed(name,'Command unavailable. Check the bot configuration and database.',{error:true}))
  if(i.deferred||i.replied){
   try{await i.editReply(reply)}catch{
    await i.editReply({content:'This command could not be completed.',embeds:[],allowedMentions:{parse:[]}}).catch(()=>{})
   }
  }else await i.reply(reply).catch(()=>{})
 }
})
client.on('error',error=>console.error('Discord connection error:',error.message))
if(config.delivery)void import('./workers/delivery.mjs').catch(error=>console.error('Delivery worker failed:',error.message))
client.login(config.token).catch(error=>{console.error('Login failed:',error.message);process.exitCode=1})
