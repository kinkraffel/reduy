
const { SlashCommandBuilder } = require('discord.js');
const { changeRank } = require('../lib/rank');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('promote')
    .setDescription('Promote anggota dari Trial menjadi Member.')
    .addUserOption(option =>
      option
        .setName('anggota')
        .setDescription('Anggota yang akan dipromosikan')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('alasan')
        .setDescription('Alasan promote')
        .setRequired(true)
    ),

  async execute(interaction) {
    return changeRank(interaction, {
      action: 'PROMOTE',
      fromEnv: 'TRIAL_ROLE_ID',
      toEnv: 'MEMBER_ROLE_ID',
      color: 0x57F287,
      successText: 'PROMOTE'
    });
  }
};
