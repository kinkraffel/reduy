
const { SlashCommandBuilder } = require('discord.js');
const { changeRank } = require('../lib/rank');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('demote')
    .setDescription('Demote anggota dari Member menjadi Trial.')
    .addUserOption(option =>
      option
        .setName('anggota')
        .setDescription('Anggota yang akan didemot')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('alasan')
        .setDescription('Alasan demote')
        .setRequired(true)
    ),

  async execute(interaction) {
    return changeRank(interaction, {
      action: 'DEMOTE',
      fromEnv: 'MEMBER_ROLE_ID',
      toEnv: 'TRIAL_ROLE_ID',
      color: 0xED4245,
      successText: 'DEMOTE'
    });
  }
};
