
require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  Collection,
  Events,
  MessageFlags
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
