const {
  SlashCommandBuilder,
  MessageFlags
} = require('discord.js');

const { panel } = require('../lib/tickets');
const { guard } = require('../lib/auth');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('recruitment')
    .setDescription('Panel Recruitment PANTIASUHAN'),

  async execute(interaction) {
    if (!(await guard(interaction))) return;

    await interaction.reply({
      content: 'PANTIASUHAN Recruitment Management',
      components: [panel()],
      flags: MessageFlags.Ephemeral
    });
  }
};