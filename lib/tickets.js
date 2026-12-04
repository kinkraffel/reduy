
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

const COLORS = {
  primary: 0x263B65,
  success: 0x57F287,
  danger: 0xED4245,
  warning: 0xFEE75C,
  neutral: 0x2B2D31
};

const FOOTER = 'PANTIASUHAN#SAMP • A.K.A ODNOL|GEO';

const ephemeral = {
  flags: MessageFlags.Ephemeral
};

// ==========================================
// EMBED HELPER
// ==========================================

function createEmbed(title, description, color = COLORS.primary) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description || '—')
    .setFooter({
      text: FOOTER
    })
    .setTimestamp();
}

// ==========================================
// BUTTON HELPER
// ==========================================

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

      // Role Reviewer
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

    // ======================================
    // CREATE CHANNEL
    // ======================================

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

      // ====================================
      // TICKET EMBED
      // ====================================

      const ticketEmbed = createEmbed(
        'FORMULIR PENDAFTARAN',
        `Selamat datang <@${i.user.id}>!\n\n` +
        'Terima kasih atas minatmu untuk bergabung bersama Panti Asuhan.\n' +
        'Silakan isi formulir berikut dengan lengkap dan jujur.'
      )
        .setAuthor({
          name: 'PANTIASUHAN#SAMP • RECRUITMENT'
        })
        .addFields(
          {
            name: '01 • PERSONAL INFO',
            value:
              '```text\n' +
              'Nama :\n' +
              'Umur :\n' +
              'Device :\n' +
              'Community/Fam sebelumnya :\n' +
              '```'
          },
          {
            name: '02 • PENGALAMAN GETEA',
            value:
              '```text\n' +
              'Berapa lama bermain SA-MP :\n' +
              'Kesibukan :\n' +
              'Link GP/Gameplay (2 menit, no cut/edit) :\n' +
              '```'
          },
                    {
            name: '03 • Others',
            value:
              '• Isi seluruh pertanyaan dengan benar.\n' +
              '• Gameplay minimal 2 menit tanpa cut/edit.\n' +
              '• Tunggu pemeriksaan Reviewer.\n' +
              '• Baca dan pahami syarat join sebelum mengisi ticket.\n' +
              '• Jangan spam atau mention Reviewer berulang kali.'
          },
          {
            name: 'TICKET ID',
            value: `#${result.insertId}`,
            inline: true
          },
          {
            name: 'STATUS',
            value: '🟡 PENDING',
            inline: true
          }
        );

      await channel.send({
        content: `<@${i.user.id}> <@&${reviewerRoleId}>`,

        allowedMentions: {
          users: [i.user.id],
          roles: [reviewerRoleId]
        },

        embeds: [ticketEmbed],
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

    if (!permitted(i)) {
      return i.reply({
        content: 'Hanya Admin atau Staff yang dapat menggunakan panel ini.',
        ...ephemeral
      });
    }

    // ======================================
    // PUBLISH RECRUITMENT
    // ======================================

    if (action === 'publish') {
      const recruitmentEmbed = createEmbed(
        'OPEN RECRUITMENT',
        '### WE ARE LOOKING FOR NEW MEMBERS\n\n' +
        'Panti Asuhan membuka kesempatan bagi anggota baru untuk bergabung bersama komunitas kami.\n\n' +
        '**HOW TO APPLY**\n' +
        '1. Klik tombol **Open Ticket**.\n' +
        '2. Isi formulir pendaftaran dengan lengkap.\n' +
        '3. Tunggu proses pemeriksaan oleh Reviewer.\n\n' +
        '**INFORMATION**\n' +
        '• Ticket bersifat private.\n' +
        '• Hanya pendaftar dan Reviewer yang dapat melihat ticket.\n' +
        '• Pastikan semua informasi yang diberikan benar.'
      )
        .setAuthor({
          name: 'PANTIASUHAN#SAMP • CONTACT GEO/ODNOL FOR BOT'
        })
        .addFields({
          name: 'RECRUITMENT STATUS',
          value: '🟢 APPLICATION OPEN'
        });

      const row = new ActionRowBuilder().addComponents(
        btn('ticket:create', 'Open Ticket', ButtonStyle.Success)
      );

      await i.channel.send({
        embeds: [recruitmentEmbed],
        components: [row]
      });

      return i.reply({
        content: 'Panel Recruitment berhasil diterbitkan.',
        ...ephemeral
      });
    }

    // ======================================
    // LIST TICKET
    // ======================================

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

    // ======================================
    // OPEN / CLOSE RECRUITMENT
    // ======================================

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
      content:
        'Kamu tidak memiliki akses untuk memproses recruitment. Hanya role Reviewer yang dapat melakukan Accept atau Reject.',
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
        console.error('[MEMBER ROLE ERROR]', error);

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

  const [updateResult] = await db.execute(
    `UPDATE recruitment_tickets
     SET status=?, reviewed_by=?, closed_at=NOW()
     WHERE id=? AND status='open'`,
    [status, i.user.id, ticket.id]
  );

  if (!updateResult.affectedRows) {
    return i.editReply(
      'Ticket sudah diproses oleh Reviewer lain.'
    );
  }

  // ========================================
  // SEND ACCEPTED / REJECTED LOG
  // ========================================

  const logChannelId = action === 'accept'
    ? process.env.LOG_PROMOTE_CHANNEL_ID
    : process.env.LOG_DENIED_CHANNEL_ID;

  let logSent = false;

  if (logChannelId) {
    try {
      const logChannel = await guild.channels
        .fetch(logChannelId)
        .catch(() => null);

      if (
        logChannel &&
        logChannel.isTextBased() &&
        logChannel.permissionsFor(guild.members.me)?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.EmbedLinks
        ])
      ) {
        const accepted = action === 'accept';

        const logEmbed = createEmbed(
          accepted
            ? 'RECRUITMENT • ACCEPTED'
            : 'RECRUITMENT • REJECTED',
          accepted
            ? 'Pendaftaran berhasil diterima dan calon member telah dinyatakan lolos.'
            : 'Pendaftaran telah ditolak oleh Reviewer.',
          accepted ? COLORS.success : COLORS.danger
        )
          .addFields(
            {
              name: 'PENDAFTAR',
              value: `<@${ticket.discord_id}>`,
              inline: true
            },
            {
              name: 'REVIEWER',
              value: `<@${i.user.id}>`,
              inline: true
            },
            {
              name: 'TICKET ID',
              value: `#${ticket.id}`,
              inline: true
            },
            {
              name: 'ALASAN KEPUTUSAN',
              value: reason.slice(0, 1024)
            },
            {
              name: 'CHANNEL TICKET',
              value: `#${i.channel.name}`
            },
            {
              name: 'HASIL',
              value: accepted
                ? '🟢 ACCEPTED'
                : '🔴 REJECTED',
              inline: true
            }
          );

        await logChannel.send({
          embeds: [logEmbed],
          allowedMentions: {
            parse: []
          }
        });

        logSent = true;
      } else {
        console.warn(
          `[RECRUITMENT] Channel log ${logChannelId} tidak ditemukan atau permission bot tidak cukup.`
        );
      }
    } catch (error) {
      console.error(
        '[RECRUITMENT LOG ERROR]',
        error
      );
    }
  } else {
    console.warn(
      acceptedLogName(action) + ' belum diatur di Railway Variables.'
    );
  }

  // ========================================
  // RESPONSE REVIEWER
  // ========================================

  await i.editReply(
    `Pendaftaran berhasil **${status.toUpperCase()}**.` +
    (
      logSent
        ? ' Log berhasil dikirim.'
        : ' Namun log belum berhasil dikirim. Periksa konfigurasi channel log.'
    )
  );

  // ========================================
  // DECISION MESSAGE
  // ========================================

  await i.channel.send({
    content:
      `**RECRUITMENT ${status.toUpperCase()}**\n\n` +
      `**Reviewer:** <@${i.user.id}>\n` +
      `**Alasan:** ${reason}\n\n` +
      'Channel ticket akan dihapus.',

    allowedMentions: {
      users: [i.user.id]
    }
  }).catch(console.error);

  // ========================================
  // DELETE TICKET
  // ========================================

  await i.channel.delete(
    `Recruitment ticket ${status} by ${i.user.id}`
  ).catch(console.error);
}

// ==========================================
// LOG ENV HELPER
// ==========================================

function acceptedLogName(action) {
  return action === 'accept'
    ? 'LOG_PROMOTE_CHANNEL_ID'
    : 'LOG_DENIED_CHANNEL_ID';
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  panel,
  handle
};
