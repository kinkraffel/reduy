
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags
} = require('discord.js');

const db = require('./db');
const { permitted } = require('./auth');

const ephemeral = {
  flags: MessageFlags.Ephemeral
};

function btn(id, label, style) {
  return new ButtonBuilder()
    .setCustomId(id)
    .setLabel(label)
    .setStyle(style);
}

// ==========================================
// ADMIN PANEL
// ==========================================

function panel() {
  return new ActionRowBuilder().addComponents(
    btn('ticket:publish', 'Publish Panel', ButtonStyle.Primary),
    btn('ticket:openrecruit', 'Open Recruitment', ButtonStyle.Success),
    btn('ticket:closerecruit', 'Close Recruitment', ButtonStyle.Danger),
    btn('ticket:list', 'List Ticket', ButtonStyle.Secondary)
  );
}

// ==========================================
// TICKET BUTTONS
// ==========================================

function ticketActions() {
  return new ActionRowBuilder().addComponents(
    btn('ticket:accept', 'Accept', ButtonStyle.Success),
    btn('ticket:reject', 'Reject', ButtonStyle.Danger)
  );
}

// ==========================================
// CHECK REVIEWER ROLE
// ==========================================

async function isReviewer(interaction) {
  const roleId = process.env.RECRUITMENT_REVIEWER_ROLE_ID;

  if (!roleId) {
    console.error(
      '[RECRUITMENT] RECRUITMENT_REVIEWER_ROLE_ID belum diatur.'
    );
    return false;
  }

  const member = interaction.member?.roles?.cache
    ? interaction.member
    : await interaction.guild.members
        .fetch(interaction.user.id)
        .catch(() => null);

  return member?.roles?.cache?.has(roleId) || false;
}

// ==========================================
// MAIN INTERACTION
// ==========================================

async function handle(i) {
  const isTicketButton =
    i.isButton() &&
    i.customId.startsWith('ticket:');

  const isTicketModal =
    i.isModalSubmit() &&
    i.customId.startsWith('ticket:review:');

  if (!isTicketButton && !isTicketModal) return;

  const action = isTicketModal
    ? i.customId.split(':')[2]
    : i.customId.split(':')[1];

  const guild = i.guild;

  if (!guild) return;

  // ========================================
  // CREATE TICKET
  // ========================================

  if (action === 'create') {
    const [settings] = await db.execute(
      `SELECT is_open
       FROM recruitment_settings
       WHERE guild_id=?`,
      [i.guildId]
    );

    if (!settings[0]?.is_open) {
      return i.reply({
        content: 'Recruitment sedang ditutup.',
        ...ephemeral
      });
    }

    await i.deferReply(ephemeral);

    // Cek ticket aktif
    const [existing] = await db.execute(
      `SELECT channel_id
       FROM recruitment_tickets
       WHERE guild_id=?
       AND discord_id=?
       AND status='open'
       LIMIT 1`,
      [i.guildId, i.user.id]
    );

    if (existing.length) {
      const oldChannel = await guild.channels
        .fetch(existing[0].channel_id)
        .catch(() => null);

      if (oldChannel) {
        return i.editReply(
          `Kamu sudah memiliki ticket: ${oldChannel}`
        );
      }

      await db.execute(
        `UPDATE recruitment_tickets
         SET status='closed', closed_at=NOW()
         WHERE guild_id=?
         AND discord_id=?
         AND status='open'`,
        [i.guildId, i.user.id]
      );
    }

    // Validasi role reviewer
    const reviewerRoleId =
      process.env.RECRUITMENT_REVIEWER_ROLE_ID;

    if (!reviewerRoleId) {
      return i.editReply(
        'RECRUITMENT_REVIEWER_ROLE_ID belum diatur di Railway.'
      );
    }

    if (!guild.roles.cache.has(reviewerRoleId)) {
      return i.editReply(
        'Role reviewer tidak ditemukan di server.'
      );
    }

    const bot = await guild.members.fetchMe();

    if (!bot.permissions.has(
      PermissionFlagsBits.ManageChannels
    )) {
      return i.editReply(
        'Bot membutuhkan permission Manage Channels.'
      );
    }

    // ======================================
    // PRIVATE CHANNEL PERMISSIONS
    // HANYA PENDAFTAR + REVIEWER + BOT
    // ======================================

    const overwrites = [
      {
        id: guild.id,
        deny: [
          PermissionFlagsBits.ViewChannel
        ]
      },

      // Pendaftar
      {
        id: i.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory
        ]
      },

      // Satu role reviewer pilihan
      {
        id: reviewerRoleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory
        ]
      },

      // Bot
      {
        id: bot.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ReadMessageHistory
        ]
      }
    ];

    // Buat channel
    const channel = await guild.channels.create({
      name: `recruit-${i.user.username
        .replace(/[^a-z0-9]/gi, '')
        .slice(0, 12)
        .toLowerCase()}-${i.user.id.slice(-4)}`,

      type: ChannelType.GuildText,

      parent: process.env.TICKET_CATEGORY_ID || undefined,

      permissionOverwrites: overwrites,

      reason: `Recruitment ticket ${i.user.id}`
    });

    try {
      // Simpan database
      const [result] = await db.execute(
        `INSERT INTO recruitment_tickets
         (guild_id, discord_id, channel_id, status)
         VALUES (?, ?, ?, 'open')`,
        [i.guildId, i.user.id, channel.id]
      );

      // Embed recruitment
      const embed = new EmbedBuilder()
        .setTitle('PANTIASUHAN • RECRUITMENT FORM')
        .setDescription(
          `Selamat datang <@${i.user.id}>!\n\n` +
          'Mohon tunggu admin membalas anda, jangan spam tag.\n\n' +
          'Silakan isi formulir berikut dengan lengkap dan jujur. ' +
          'Salin format di bawah, isi jawabanmu, kemudian kirim di channel ticket ini.'
        )
        .addFields(
          {
            name: 'FORM PENDAFTARAN',
            value:
              '```text\n' +
              'Nama :\n' +
              'Umur :\n' +
              'Device :\n' +
              'Community/Fam sebelumnya :\n' +
              'Berapa lama bermain SA-MP :\n' +
              'Kesibukan :\n' +
              'Link GP/Gameplay swac 1 menit no cut no edit :\n' +
              '```'
          },
          {
            name: 'INFORMASI',
            value:
              '• Isi semua pertanyaan.\n' +
              '• Gameplay minimal 1 menit tanpa cut/edit.\n' +
              '• Tunggu balasan admin.\n' +
              '• Jangan spam atau mention Staff berulang kali.'
          },
          {
            name: 'Ticket ID',
            value: String(result.insertId),
            inline: true
          },
          {
            name: 'Status',
            value: 'PENDING',
            inline: true
          }
        )
        .setColor(0x2b2d31)
        .setFooter({
          text: 'PANTIASUHAN • Recruitment System'
        })
        .setTimestamp();

      await channel.send({
        content:
          `<@${i.user.id}> <@&${reviewerRoleId}>`,

        allowedMentions: {
          users: [i.user.id],
          roles: [reviewerRoleId]
        },

        embeds: [embed],
        components: [ticketActions()]
      });

      return i.editReply(
        `Ticket berhasil dibuat: ${channel}`
      );

    } catch (error) {
      await channel.delete().catch(() => {});
      throw error;
    }
  }

  // ========================================
  // ADMIN MANAGEMENT PANEL
  // ========================================

  if ([
    'publish',
    'openrecruit',
    'closerecruit',
    'list'
  ].includes(action)) {

    // Panel management tetap menggunakan auth lama
    if (!permitted(i)) {
      return i.reply({
        content: 'Hanya Admin atau Staff yang dapat menggunakan panel ini.',
        ...ephemeral
      });
    }

    // Publish Recruitment
    if (action === 'publish') {
      const embed = new EmbedBuilder()
        .setTitle('PANTIASUHAN • OPEN RECRUITMENT')
        .setDescription(
          'PANTIASUHAN sedang membuka recruitment anggota baru!\n\n' +
          'Untuk bergabung, silakan klik tombol **Open Ticket** di bawah.\n\n' +
          'Setelah ticket dibuat, kamu akan diminta mengisi formulir pendaftaran SA-MP.\n\n' +
          'Ticket bersifat private dan hanya dapat dilihat oleh pendaftar serta Reviewer.'
        )
        .setColor(0x2b2d31)
        .setFooter({
          text: 'PANTIASUHAN COMMUNITY'
        });

      const row = new ActionRowBuilder().addComponents(
        btn('ticket:create', 'Open Ticket', ButtonStyle.Success)
      );

      await i.channel.send({
        embeds: [embed],
        components: [row]
      });

      return i.reply({
        content: 'Panel Recruitment berhasil diterbitkan.',
        ...ephemeral
      });
    }

    // List Ticket
    if (action === 'list') {
      const [rows] = await db.execute(
        `SELECT id, discord_id, channel_id, status
         FROM recruitment_tickets
         WHERE guild_id=?
         ORDER BY id DESC
         LIMIT 15`,
        [i.guildId]
      );

      const content = rows.length
        ? rows.map(t =>
            `#${t.id} • <@${t.discord_id}> • ${t.status} • <#${t.channel_id}>`
          ).join('\n')
        : 'Belum ada ticket.';

      return i.reply({
        content,
        allowedMentions: { parse: [] },
        ...ephemeral
      });
    }

    // Open / Close Recruitment
    const isOpen = action === 'openrecruit' ? 1 : 0;

    await db.execute(
      `INSERT INTO recruitment_settings(guild_id, is_open)
       VALUES(?, ?)
       ON DUPLICATE KEY UPDATE is_open=VALUES(is_open)`,
      [i.guildId, isOpen]
    );

    return i.reply({
      content: isOpen
        ? 'Recruitment berhasil dibuka.'
        : 'Recruitment berhasil ditutup.',
      ...ephemeral
    });
  }

  // ========================================
  // ONLY REVIEWER CAN ACCEPT / REJECT
  // ========================================

  if (!['accept', 'reject'].includes(action)) {
    return;
  }

  if (!(await isReviewer(i))) {
    return i.reply({
      content: 'Kamu tidak memiliki akses untuk memproses recruitment. Hanya role Reviewer yang dapat melakukan Accept atau Reject.',
      ...ephemeral
    });
  }

  // ========================================
  // GET TICKET DATA
  // ========================================

  const [rows] = await db.execute(
    `SELECT *
     FROM recruitment_tickets
     WHERE guild_id=? AND channel_id=?
     LIMIT 1`,
    [i.guildId, i.channelId]
  );

  const ticket = rows[0];

  if (!ticket) {
    return i.reply({
      content: 'Ticket tidak ditemukan.',
      ...ephemeral
    });
  }

  if (ticket.status !== 'open') {
    return i.reply({
      content: 'Ticket ini sudah selesai.',
      ...ephemeral
    });
  }

  // ========================================
  // OPEN REASON MODAL
  // ========================================

  if (isTicketButton) {
    const modal = new ModalBuilder()
      .setCustomId(`ticket:review:${action}`)
      .setTitle(
        action === 'accept'
          ? 'Accept Recruitment'
          : 'Reject Recruitment'
      );

    const reasonInput = new TextInputBuilder()
      .setCustomId('reason')
      .setLabel('Alasan keputusan')
      .setPlaceholder(
        action === 'accept'
          ? 'Tuliskan alasan menerima pendaftaran...'
          : 'Tuliskan alasan menolak pendaftaran...'
      )
      .setStyle(TextInputStyle.Paragraph)
      .setMinLength(3)
      .setMaxLength(1000)
      .setRequired(true);

    modal.addComponents(
      new ActionRowBuilder().addComponents(reasonInput)
    );

    return i.showModal(modal);
  }

  // ========================================
  // PROCESS REASON MODAL
  // ========================================

  if (!isTicketModal) return;

  const reason = i.fields
    .getTextInputValue('reason')
    .trim();

  if (reason.length < 3) {
    return i.reply({
      content: 'Alasan minimal 3 karakter.',
      ...ephemeral
    });
  }

  await i.deferReply(ephemeral);

  // ========================================
  // ACCEPT PROCESS
  // ========================================

  let member = null;

  if (action === 'accept') {
    member = await guild.members
      .fetch(ticket.discord_id)
      .catch(() => null);

    if (!member) {
      return i.editReply(
        'Calon member sudah tidak berada di server.'
      );
    }

    const roleId = process.env.MEMBER_ROLE_ID;

    if (roleId) {
      try {
        await member.roles.add(
          roleId,
          `Accepted by ${i.user.tag}: ${reason}`
        );
      } catch (error) {
        return i.editReply(
          'Gagal memberikan role Member: ' + error.message
        );
      }
    }

    // Simpan member ke database
    await db.execute(
      `INSERT INTO members
       (guild_id, discord_id, nickname, status)
       VALUES (?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE
       nickname=VALUES(nickname),
       status='active'`,
      [
        i.guildId,
        ticket.discord_id,
        member.displayName
      ]
    );
  }

  // ========================================
  // UPDATE TICKET STATUS
  // ========================================

  const status = action === 'accept'
    ? 'accepted'
    : 'rejected';

  await db.execute(
    `UPDATE recruitment_tickets
     SET status=?, reviewed_by=?, closed_at=NOW()
     WHERE id=? AND status='open'`,
    [status, i.user.id, ticket.id]
  );

  // ========================================
  // SEND LOGS
  // ========================================

  const logChannelId =
  action === 'accept'
    ? process.env.LOG_PROMOTE_CHANNEL_ID
    : process.env.LOG_DENIED_CHANNEL_ID;

let logSent = false;

if (logChannelId) {
  try {
    const logChannel = await guild.channels
      .fetch(logChannelId);

    if (logChannel && logChannel.isTextBased()) {
      const logEmbed = new EmbedBuilder()
        .setTitle(
          action === 'accept'
            ? 'RECRUITMENT • ACCEPTED'
            : 'RECRUITMENT • REJECTED'
        )
        .setColor(
          action === 'accept'
            ? 0x57f287
            : 0xed4245
        )
        .addFields(
          {
            name: 'Pendaftar',
            value: `<@${ticket.discord_id}>`,
            inline: true
          },
          {
            name: 'Reviewer',
            value: `<@${i.user.id}>`,
            inline: true
          },
          {
            name: 'Ticket ID',
            value: String(ticket.id),
            inline: true
          },
          {
            name: 'Alasan',
            value: reason.slice(0, 1024)
          },
          {
            name: 'Channel Ticket',
            value: `#${i.channel.name}`
          }
        )
        .setTimestamp();

      await logChannel.send({
        embeds: [logEmbed],
        allowedMentions: {
          parse: []
        }
      });

      logSent = true;
    }
  } catch (error) {
    console.error(
      '[RECRUITMENT LOG ERROR]',
      error
    );
  }
} else {
  console.warn(
    action === 'accept'
      ? '[RECRUITMENT] LOG_PROMOTE_CHANNEL_ID belum diatur.'
      : '[RECRUITMENT] LOG_DENIED_CHANNEL_ID belum diatur.'
  );
}

  // ========================================
  // RESPONSE
  // ========================================

  await i.editReply(
    `Pendaftaran berhasil **${status.toUpperCase()}**.` +
    (
      logSent
        ? ' Log berhasil dikirim.'
        : ' Log gagal dikirim. Periksa LOG_CHANNEL_ID dan permission bot.'
    )
  );

  // Pesan keputusan
  await i.channel.send({
    content:
      `Ticket **${status.toUpperCase()}** oleh <@${i.user.id}>.\n` +
      `**Alasan:** ${reason}\n` +
      'Channel ticket akan dihapus.',

    allowedMentions: {
      users: [i.user.id]
    }
  }).catch(console.error);

  // Hapus ticket
  await i.channel.delete(
    `Recruitment ticket ${status} by ${i.user.id}`
  ).catch(console.error);
}

module.exports = {
  panel,
  handle
};
