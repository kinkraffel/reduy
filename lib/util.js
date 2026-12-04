
const { EmbedBuilder } = require('discord.js');

const COLORS = {
  primary: 0x263B65,
  success: 0x57F287,
  danger: 0xED4245,
  warning: 0xFEE75C,
  neutral: 0x2B2D31
};

const FOOTER = 'PANTIASUHAN • COMMUNITY SYSTEM';

function embed(title, description, color = COLORS.primary) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description || '—')
    .setFooter({ text: FOOTER })
    .setTimestamp();
}

function clip(value, maxLength = 1000) {
  return String(value ?? '—').slice(0, maxLength);
}

function baseEmbed(title, description, color = COLORS.primary) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description || '—')
    .setFooter({ text: FOOTER })
    .setTimestamp();
}

module.exports = {
  COLORS,
  FOOTER,
  embed,
  clip,
  baseEmbed
};
