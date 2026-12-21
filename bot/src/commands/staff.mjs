import { EmbedBuilder } from 'discord.js'
import { config } from '../config.mjs'
import { db, checked } from '../services/database.mjs'
import { issueDiscount, normalizeCode } from '../services/discounts.mjs'
import { date, safe } from '../services/format.mjs'
import { commandEmbed } from '../services/embeds.mjs'
export const staffCommands={
  async discount(i) {
    const user=i.options.getUser('user',true), percent=i.options.getInteger('percent',true)
    if(user.bot||![5,10,15].includes(percent))return 'Choose a human user and a supported percentage.'
    const code=await issueDiscount(user.id,percent,i.user.id)
    let sent=false
    try{await user.send({embeds:[commandEmbed('discount','Your discount is '+percent+'% off. Code: `'+code+'`\n'+config.website)],allowedMentions:{parse:[]}});sent=true}catch{}
    return 'Created `'+code+'` for '+safe(user.username)+' · '+percent+'% off. '+(sent?'Sent by DM.':'DM unavailable. Share privately.')
  },
  async revoke(i) {
    const code=normalizeCode(i.options.getString('code',true))
    const rows=checked(await db.from('discount_codes').update({active:false}).eq('code',code).select('code'))
    return rows.length?'Discount disabled.':'Code not found.'
  },
  async discounts() {
    const rows=checked(await db.from('discount_codes').select('code,percent,active,recipient_discord_id').order('created_at',{ascending:false}).limit(15))
    return rows.length?rows.map(r=>'`'+r.code+'` · '+r.percent+'% · '+(r.active?'Active':'Disabled')+' · '+(r.recipient_discord_id||'General')).join('\n'):'No discount codes found.'
  },
  async announce(i) {
    const embed=new EmbedBuilder().setColor(0x3589ff).setTitle(i.options.getString('title',true))
      .setDescription(i.options.getString('message',true)).setURL(config.website).setTimestamp().setFooter({text:'Nexora Labs'})
    if(!i.channel?.isSendable())return 'This channel cannot receive announcements.'
    await i.channel.send({embeds:[embed],allowedMentions:{parse:[]}})
    return 'Announcement published.'
  }
}
