require('dotenv').config();const {REST,Routes}=require('discord.js');const fs=require('node:fs');const path=require('node:path');
const commands=fs.readdirSync(path.join(__dirname,'commands')).filter(f=>f.endsWith('.js')).map(f=>require('./commands/'+f).data.toJSON());
(async()=>{await new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN).put(Routes.applicationGuildCommands(process.env.CLIENT_ID,process.env.GUILD_ID),{body:commands});console.log('Berhasil deploy '+commands.length+' slash command ke server.');})().catch(e=>{console.error(e);process.exitCode=1});
