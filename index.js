
require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  Collection,
  Events,
  MessageFlags,
  EmbedBuilder,
  PermissionFlagsBits
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');
const db = require('./lib/db');

// =========================
// VALIDASI ENV
// =========================

for (const k of ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID']) {
  if (!process.env[k] || process.env[k].startsWith('ISI_')) {
    throw Error('Isi ' + k + ' di .env');
  }
}

// =========================
// DISCORD CLIENT
// =========================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds
  ]
});

client.commands = new Collection();

// =========================
// LOAD COMMANDS
// =========================

const commandPath = path.join(__dirname, 'commands');

for (const file of fs.readdirSync(commandPath).filter(f => f.endsWith('.js'))) {
  const command = require('./commands/' + file);

  if (command.data && command.execute) {
    client.commands.set(command.data.name, command);
  }
}

// =========================
// ACCESS LOG HELPER
// =========================

async function logAccess(i) {
  const logChannelId = process.env.BOT_ACCESS_LOG_CHANNEL_ID;

  if (!logChannelId) return;

  // Tidak mencatat akun bot
  if (i.user?.bot) return;

  try {
    let action = 'Unknown Interaction';
    let details = '—';

    // Slash Command
    if (i.isChatInputCommand()) {
      action = 'Slash Command';
      details = `/${i.commandName}`;
    }

    // Button
    else if (i.isButton()) {
      action = 'Button';
      details = i.customId;
    }

    // Select Menu
    else if (i.isAnySelectMenu()) {
      action = 'Select Menu';
      details = i.customId;
    }

    // Modal
    else if (i.isModalSubmit()) {
      action = 'Modal Submit';
      details = i.customId;
    }

    // Context Menu
    else if (i.isContextMenuCommand()) {
      action = 'Context Menu';
      details = i.commandName;
    }

    else {
      action = 'Other Interaction';
      details = i.type.toString();
    }

    const logChannel =
      client.channels.cache.get(logChannelId) ||
      await client.channels.fetch(logChannelId).catch(() => null);

    if (!logChannel || !logChannel.isTextBased()) {
      console.error('[ACCESS LOG] Channel tidak ditemukan.');
      return;
    }

    const botMember = i.guild
      ? await i.guild.members.fetchMe().catch(() => null)
      : null;

    if (
      botMember &&
      !logChannel.permissionsFor(botMember)?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks
      ])
    ) {
      console.error('[ACCESS LOG] Permission bot tidak cukup.');
      return;
    }

    const accessEmbed = new EmbedBuilder()
      .setColor(0x263B65)
      .setTitle('PANTIASUHAN • BOT ACCESS LOG')
      .setDescription(
        `**${i.user.tag}** telah menggunakan bot PANTIASUHAN.`
      )
      .addFields(
        {
          name: 'USER',
          value: `<@${i.user.id}>`,
          inline: true
        },
        {
          name: 'DISCORD ID',
          value: `\`${i.user.id}\``,
          inline: true
        },
        {
          name: 'AKTIVITAS',
          value: action,
          inline: true
        },
        {
          name: 'DETAIL',
          value: `\`${String(details).slice(0, 1000)}\``
        },
        {
          name: 'SERVER',
          value: i.guild
            ? `${i.guild.name}\n\`${i.guild.id}\``
            : 'Direct Message',
          inline: true
        },
        {
          name: 'CHANNEL',
          value: i.channel
            ? `${i.channel}\n\`${i.channel.id}\``
            : 'Tidak tersedia',
          inline: true
        }
      )
      .setThumbnail(i.user.displayAvatarURL())
      .setFooter({
        text: 'PANTIASUHAN#SAMP • CONTACT GEO/ODNOL FOR BOT'
      })
      .setTimestamp();

    await logChannel.send({
      embeds: [accessEmbed],
      allowedMentions: {
        parse: []
      }
    });

  } catch (error) {
    console.error('[ACCESS LOG ERROR]', error);
  }
}

// =========================
// BOT READY
// =========================

client.once(Events.ClientReady, async (c) => {
  console.log('PANTIASUHAN online: ' + c.user.tag);

  c.user.setPresence({
    status: 'online'
  });

  console.log('Status Discord: ONLINE');

  try {
    await db.query('SELECT 1');
    console.log('MySQL terhubung');
  } catch (error) {
    console.error('MySQL gagal:', error.message);
  }

  if (process.env.BOT_ACCESS_LOG_CHANNEL_ID) {
    console.log('Bot Access Logs: ENABLED');
  } else {
    console.warn('BOT_ACCESS_LOG_CHANNEL_ID belum diatur.');
  }
});

// =========================
// DISCORD CONNECTION LOG
// =========================

client.on(Events.ShardDisconnect, (event) => {
  console.error('[DISCORD DISCONNECT]', event.code);
});

client.on(Events.ShardReconnecting, () => {
  console.log('[DISCORD] Reconnecting...');
});

client.on(Events.ShardError, (error) => {
  console.error('[DISCORD SHARD ERROR]', error);
});

// =========================
// INTERACTION HANDLER
// =========================

client.on(Events.InteractionCreate, async (i) => {
  // Catat interaksi pengguna tanpa menunggu pengiriman log
  // agar tidak menghambat proses utama bot.
  if (!i.isAutocomplete()) {
    logAccess(i).catch(error => {
      console.error('[ACCESS LOG ERROR]', error);
    });
  }

  try {

    // 1. SLASH COMMANDS
    if (i.isChatInputCommand()) {
      const command = client.commands.get(i.commandName);

      if (command) {
        await command.execute(i);
      }

      return;
    }

    // 2. RECRUITMENT TICKET
    if (
      (i.isButton() || i.isModalSubmit()) &&
      i.customId?.startsWith('ticket:')
    ) {
      await require('./lib/tickets').handle(i);
      return;
    }

    // 3. CRUD PANEL + ANNOUNCEMENT
    if (
      i.customId?.startsWith('panel:') ||
      i.customId?.startsWith('panelmodal:')
    ) {
      await require('./lib/panel').handle(i);
      return;
    }

    // 4. OTHER INTERACTIONS
    if (i.isButton() || i.isModalSubmit()) {
      await require('./lib/interactions')(i);
      return;
    }

  } catch (error) {

    console.error('[INTERACTION ERROR]', error);

    const msg = {
      content: 'Terjadi kesalahan. Periksa terminal bot.',
      flags: MessageFlags.Ephemeral
    };

    try {
      if (i.replied || i.deferred) {
        await i.followUp(msg);
      } else {
        await i.reply(msg);
      }
    } catch (err) {
      console.error('[REPLY ERROR]', err.message);
    }
  }
});

// =========================
// LOGIN BOT
// =========================

client.login(process.env.DISCORD_TOKEN).catch(error => {
  console.error('[LOGIN ERROR]', error);
});
