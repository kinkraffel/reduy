const {EmbedBuilder}=require('discord.js');
const embed=(title,description)=>new EmbedBuilder().setColor(0x263b65).setTitle(title).setDescription(description||'—').setTimestamp();
const clip=(v,n=1000)=>String(v??'—').slice(0,n);
module.exports={embed,clip};
