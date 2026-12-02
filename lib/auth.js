const {MessageFlags}=require('discord.js');
function permitted(i,level='staff') {if(!i.inGuild())return false;if(i.memberPermissions?.has('Administrator'))return true;const roles=i.member?.roles;const has=id=>!!id&&roles?.cache?.has(id);return has(process.env.ADMIN_ROLE_ID)||(level==='staff'&&has(process.env.STAFF_ROLE_ID));}
async function guard(i,level='staff'){if(permitted(i,level))return true;await i.reply({content:'Kamu tidak memiliki izin untuk perintah ini.',flags:MessageFlags.Ephemeral});return false;}
module.exports={guard,permitted};
