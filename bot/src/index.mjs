import { Client, GatewayIntentBits, MessageFlags, PermissionFlagsBits } from 'discord.js'
import { config } from './config.mjs'
import { definitions, handlers } from './commands/index.mjs'
const client=new Client({intents:[GatewayIntentBits.Guilds]})
const staff=new Set(['discount','revoke','discounts','announce'])
client.once('ready',async()=>{
  try {
    const guild=await client.guilds.fetch(config.guildId)
    const existing=await guild.commands.fetch()
    const retired=existing.find(command=>command.name==='redeliver')
    if(retired)await guild.commands.delete(retired.id)
    for(const command of definitions)await guild.commands.create(command.toJSON())
    console.log('Nexora commands registered in '+guild.name)
  } catch(error){console.error('Command registration failed:',error.message)}
})
client.on('interactionCreate',async i=>{
  if(!i.isChatInputCommand()||i.guildId!==config.guildId||!handlers[i.commandName])return
  try {
    if(staff.has(i.commandName)&&!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
      await i.reply({content:'Manage Server permission is required.',flags:MessageFlags.Ephemeral});return
    }
    await i.deferReply({flags:MessageFlags.Ephemeral})
    const content=await handlers[i.commandName](i)
    await i.editReply({content:content.slice(0,2000),allowedMentions:{parse:[]}})
  }catch(error){
    console.error('Command failed:',i.commandName,error.message)
    if(i.deferred||i.replied)await i.editReply('Command unavailable. Check the bot configuration and database.').catch(()=>{})
  }
})
client.on('error',error=>console.error('Discord connection error:',error.message))
if(config.delivery)void import('./workers/delivery.mjs').catch(error=>console.error('Delivery worker failed:',error.message))
client.login(config.token).catch(error=>{console.error('Login failed:',error.message);process.exitCode=1})
