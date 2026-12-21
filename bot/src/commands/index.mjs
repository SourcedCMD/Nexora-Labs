import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js'
import { accountCommands } from './account.mjs'
import { storeCommands } from './store.mjs'
import { staffCommands } from './staff.mjs'
const command=(name,description)=>new SlashCommandBuilder().setName(name).setDescription(description)
const staff=(name,description)=>command(name,description).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
export const definitions=[
  command('website','Open the Nexora Labs website'),
  command('profile','View your linked account'),
  command('orders','View your recent purchases'),
  command('balance','View your loyalty points'),
  command('products','Browse the product catalog'),
  command('status','View recent system health checks'),
  command('license','Check one of your licenses').addStringOption(o=>o.setName('key').setDescription('License key').setRequired(true).setMaxLength(200)),
  command('support','Open Nexora support'),
  command('ticket','Open a support ticket shared with the website')
    .addStringOption(o=>o.setName('subject').setDescription('Ticket subject').setRequired(true).setMinLength(3).setMaxLength(150))
    .addStringOption(o=>o.setName('message').setDescription('Describe the issue').setRequired(true).setMaxLength(2000))
    .addStringOption(o=>o.setName('category').setDescription('Ticket category').addChoices(
      {name:'General',value:'general'},{name:'Billing',value:'billing'},{name:'Product access',value:'product'},
      {name:'Licensing',value:'license'},{name:'Technical',value:'technical'})),
  command('tickets','List your support tickets or staff inbox'),
  command('ticket-read','Read a support ticket')
    .addStringOption(o=>o.setName('ticket').setDescription('Ticket UUID').setRequired(true)),
  command('ticket-reply','Reply to a support ticket')
    .addStringOption(o=>o.setName('ticket').setDescription('Ticket UUID').setRequired(true))
    .addStringOption(o=>o.setName('message').setDescription('Reply').setRequired(true).setMaxLength(2000)),
  command('redeem','Check whether a discount code is valid for you').addStringOption(o=>o.setName('code').setDescription('Discount code').setRequired(true).setMaxLength(40)),
  staff('discount','Issue a personal discount code')
    .addUserOption(o=>o.setName('user').setDescription('Recipient').setRequired(true))
    .addIntegerOption(o=>o.setName('percent').setDescription('Discount').setRequired(true)
      .addChoices({name:'5% off',value:5},{name:'10% off',value:10},{name:'15% off',value:15})),
  staff('revoke','Disable a discount code').addStringOption(o=>o.setName('code').setDescription('Code to disable').setRequired(true).setMaxLength(40)),
  staff('discounts','List recently issued discount codes'),
  staff('announce','Publish a product announcement in this channel')
    .addStringOption(o=>o.setName('title').setDescription('Announcement title').setRequired(true).setMaxLength(150))
    .addStringOption(o=>o.setName('message').setDescription('Announcement text').setRequired(true).setMaxLength(1500))
]
export const handlers={...accountCommands,...storeCommands,...staffCommands}
