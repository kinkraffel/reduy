
const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  PermissionFlagsBits
} = require('discord.js');

const { permitted } = require('./auth');

// =========================
// LEGACY COMMAND
// =========================

const legacy = {
  announce: require('./legacy_announce'),
  recruitment: require('./legacy_recruitment')
};

// =========================
// FORM DEFINITIONS
// =========================

const definitions = {
  announce: {
    create: [
      ['judul', 'Judul'],
      ['isi', 'Isi pengumuman', 'long'],
      ['gambar', 'URL gambar (opsional)', 'short', false]
    ],

    edit: [
      ['id', 'ID pengumuman'],
      ['judul', 'Judul baru'],
      ['isi', 'Isi baru', 'long']
    ],

    delete: [
      ['id', 'ID pengumuman']
    ]
  },

  recruitment: {
    open: [],
    close: [],
    list: [],

    review: [
      ['id', 'ID pendaftaran'],
      ['status', 'Keputusan: accepted / rejected']
    ]
  }
};

// =========================
// MENU LABELS
// =========================

const labels = {
  create: '➕ Create',
  edit: '✏️ Edit',
  delete: '🗑️ Delete',
  open: '🟢 Open',
  close: '🔴 Close',
  list: '📋 List',
  review: '✅ Review'
};

// =========================
// READONLY ACTIONS
// =========================

const readonly = {
  announce: [],
  recruitment: []
};

// =========================
// HELPER
// =========================

function privateReply(content) {
  return {
    content,
    flags: MessageFlags.Ephemeral
  };
}

// =========================
// MAIN PANEL MENU
// =========================

function menu(name) {
  if (!definitions[name]) {
    throw new Error(`Panel ${name} tidak ditemukan.`);
  }

  const select = new StringSelectMenuBuilder()
    .setCustomId(`panel:${name}`)
    .setPlaceholder(`Pilih tindakan ${name}`)
    .addOptions(
      Object.keys(definitions[name]).map(action => ({
        label: labels[action] || action,
        value: action
      }))
    );

  return new ActionRowBuilder().addComponents(select);
}

// =========================
// ANNOUNCEMENT CHANNEL MENU
// =========================

function announceChannelMenu() {
  const select = new ChannelSelectMenuBuilder()
    .setCustomId('panel:announcechannel:create')
    .setPlaceholder('Pilih channel tujuan announcement')
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(1)
    .setMaxValues(1);

  return new ActionRowBuilder().addComponents(select);
}

// =========================
// CREATE MODAL
// =========================

function createModal(name, action, channelId = null) {
  const fields = definitions[name]?.[action];

  if (!fields) {
    throw new Error('Form tidak ditemukan.');
  }

  let customId = `panelmodal:${name}:${action}`;

  if (name === 'announce' && action === 'create') {
    if (!channelId) {
      throw new Error('Channel announcement belum dipilih.');
    }

    customId += `:${channelId}`;
  }

  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(`${name} - ${action}`.slice(0, 45));

  for (const [key, label, style, required] of fields) {
    const input = new TextInputBuilder()
      .setCustomId(key)
      .setLabel(label)
      .setStyle(
        style === 'long'
          ? TextInputStyle.Paragraph
          : TextInputStyle.Short
      )
      .setRequired(required !== false)
      .setMaxLength(style === 'long' ? 1900 : 200);

    modal.addComponents(
      new ActionRowBuilder().addComponents(input)
    );
  }

  return modal;
}

// =========================
// OPTIONS ADAPTER
// =========================

function optionsAdapter(values, action, interaction, channels = {}) {
  return {
    getSubcommand: () => action,

    getString: key => {
      return values[key] ?? null;
    },

    getInteger: key => {
      if (
        values[key] === undefined ||
        values[key] === null ||
        values[key] === ''
      ) {
        return null;
      }

      return Number(values[key]);
    },

    getUser: key => {
      if (!values[key]) return null;

      return {
        id: values[key],
        username: values[key]
      };
    },

    getChannel: key => {
      if (!values[key]) return null;

      return (
        channels[key] ||
        interaction.guild.channels.cache.get(values[key]) ||
        null
      );
    }
  };
}

// =========================
// RUN PANEL ACTION
// =========================

async function run(i, name, action, values) {
  if (!definitions[name]?.[action]) {
    return i.reply(
      privateReply('Tindakan tidak ditemukan.')
    );
  }

  // Permission
  if (
    !readonly[name].includes(action) &&
    !permitted(i)
  ) {
    return i.reply(
      privateReply('Hanya Admin/Staff yang dapat mengubah data.')
    );
  }

  // Validasi ID database
  if (
    values.id !== undefined &&
    !/^\d+$/.test(values.id)
  ) {
    return i.reply(
      privateReply('ID harus berupa angka.')
    );
  }

  // Validasi Discord ID
  for (const key of ['user', 'leader', 'channel']) {
    if (
      values[key] &&
      !/^\d{17,22}$/.test(values[key])
    ) {
      return i.reply(
        privateReply(`${key} harus berupa Discord ID valid.`)
      );
    }
  }

  // Validasi status
  if (
    values.status &&
    !['accepted', 'rejected'].includes(values.status)
  ) {
    return i.reply(
      privateReply('Status harus accepted atau rejected.')
    );
  }

  const resolvedChannels = {};

  if (name === 'announce' && action === 'create') {
    if (!values.channel) {
      return i.reply(
        privateReply('Channel announcement belum dipilih.')
      );
    }

    const channel = await i.guild.channels
      .fetch(values.channel)
      .catch(() => null);

    if (
      !channel ||
      channel.type !== ChannelType.GuildText
    ) {
      return i.reply(
        privateReply('Channel tujuan tidak ditemukan atau bukan text channel.')
      );
    }

    // Cek permission bot
    const bot = await i.guild.members.fetchMe();

    const permissions = channel.permissionsFor(bot);

    const requiredPermissions = [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks
    ];

    if (!permissions?.has(requiredPermissions)) {
      return i.reply(
        privateReply(
          'Bot membutuhkan permission View Channel, Send Messages, dan Embed Links pada channel tujuan.'
        )
      );
    }

    resolvedChannels.channel = channel;
  }

  const originalOptions = i.options;

  const adapter = optionsAdapter(
    values,
    action,
    i,
    resolvedChannels
  );

  Object.defineProperty(i, 'options', {
    value: adapter,
    configurable: true,
    writable: true
  });

  try {
    return await legacy[name].execute(i);
  } finally {
    // Kembalikan options bawaan Discord.js
    if (originalOptions === undefined) {
      delete i.options;
    } else {
      Object.defineProperty(i, 'options', {
        value: originalOptions,
        configurable: true,
        writable: true
      });
    }
  }
}

// =========================
// HANDLE INTERACTIONS
// =========================

async function handle(i) {

  // ANNOUNCEMENT CHANNEL SELECT
  if (
    i.isChannelSelectMenu() &&
    i.customId === 'panel:announcechannel:create'
  ) {
    if (!permitted(i)) {
      return i.reply(
        privateReply(
          'Hanya Admin/Staff yang dapat membuat announcement.'
        )
      );
    }

    const channelId = i.values[0];

    if (!channelId) {
      return i.reply(
        privateReply('Silakan pilih channel terlebih dahulu.')
      );
    }

    const channel = await i.guild.channels
      .fetch(channelId)
      .catch(() => null);

    if (
      !channel ||
      channel.type !== ChannelType.GuildText
    ) {
      return i.reply(
        privateReply('Channel yang dipilih tidak valid.')
      );
    }

    // Langsung tampilkan modal setelah memilih channel
    return i.showModal(
      createModal('announce', 'create', channelId)
    );
  }

  // MAIN SELECT MENU
  if (
    i.isStringSelectMenu() &&
    i.customId.startsWith('panel:')
  ) {
    const name = i.customId.split(':')[1];
    const action = i.values[0];

    if (!definitions[name]?.[action]) {
      return i.reply(
        privateReply('Menu tidak ditemukan.')
      );
    }

    const fields = definitions[name][action];

    if (
      !readonly[name].includes(action) &&
      !permitted(i)
    ) {
      return i.reply(
        privateReply('Tidak memiliki izin.')
      );
    }

    if (
      name === 'announce' &&
      action === 'create'
    ) {
      return i.reply({
        content:
          '**PANTIASUHAN • ANNOUNCEMENT**\n\n' +
          'Pilih channel tujuan pengumuman melalui dropdown di bawah.',

        components: [
          announceChannelMenu()
        ],

        flags: MessageFlags.Ephemeral
      });
    }

    // Action tanpa modal
    if (fields.length === 0) {
      return run(i, name, action, {});
    }

    // Modal untuk action lain
    return i.showModal(
      createModal(name, action)
    );
  }

  // MODAL SUBMIT
  if (
    i.isModalSubmit() &&
    i.customId.startsWith('panelmodal:')
  ) {
    const parts = i.customId.split(':');

    const name = parts[1];
    const action = parts[2];

    if (!definitions[name]?.[action]) {
      return i.reply(
        privateReply('Form tidak ditemukan.')
      );
    }

    const values = {};

    // Ambil input modal
    for (const [key] of definitions[name][action]) {
      values[key] = i.fields.getTextInputValue(key);
    }

    if (
      name === 'announce' &&
      action === 'create'
    ) {
      values.channel = parts[3];

      if (!values.channel) {
        return i.reply(
          privateReply(
            'Channel belum dipilih. Silakan ulangi pembuatan announcement.'
          )
        );
      }
    }

    return run(i, name, action, values);
  }
}

// =========================
// EXPORTS
// =========================

module.exports = {
  menu,
  handle,
  definitions
};
