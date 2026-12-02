const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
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

// admin panel
function panel() {
  return new ActionRowBuilder().addComponents(
    btn('ticket:publish', 'Publish Panel', ButtonStyle.Primary),
    btn('ticket:openrecruit', 'Open Recruitment', ButtonStyle.Success),
    btn('ticket:closerecruit', 'Close Recruitment', ButtonStyle.Danger),
    btn('ticket:list', 'List Ticket', ButtonStyle.Secondary)
  );
}

// tiket tmbl

function ticketActions() {
  return new ActionRowBuilder().addComponents(
    btn('ticket:claim', 'Claim', ButtonStyle.Primary),
    btn('ticket:accept', 'Accept', ButtonStyle.Success),
    btn('ticket:reject', 'Reject', ButtonStyle.Danger),
    btn('ticket:close', 'Close', ButtonStyle.Secondary)
  );
}

// interaction tiket

async function handle(i) {
  if (!i.isButton()) return;
  if (!i.customId.startsWith('ticket:')) return;

  const action = i.customId.split(':')[1];
  const guild = i.guild;

// buka tiket

  if (action === 'create') {

    const [settings] = await db.execute(
      'SELECT is_open FROM recruitment_settings WHERE guild_id=?',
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

    const bot = await guild.members.fetchMe();

    if (!bot.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return i.editReply(
        'Bot membutuhkan permission Manage Channels.'
      );
    }

    // Permission channel private
    const overwrites = [
      {
        id: guild.id,
        deny: [PermissionFlagsBits.ViewChannel]
      },
      {
        id: i.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory
        ]
      },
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

    // Akses Admin dan Staff
    for (const roleId of [
      process.env.ADMIN_ROLE_ID,
      process.env.STAFF_ROLE_ID
    ]) {
      if (roleId && guild.roles.cache.has(roleId)) {
        overwrites.push({
          id: roleId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory
          ]
        });
      }
    }

    // Membuat channel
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

      // Simpan ke MySQL
      const [result] = await db.execute(
        `INSERT INTO recruitment_tickets
         (guild_id, discord_id, channel_id, status)
         VALUES (?, ?, ?, 'open')`,
        [i.guildId, i.user.id, channel.id]
      );

      // recruitment

      const embed = new EmbedBuilder()
        .setTitle('PANTIASUHAN • RECRUITMENT FORM')
        .setDescription(
          `Selamat datang <@${i.user.id}>!\n\n` +
          'Mohon tunggu admin membalas anda, jangan spam tag\n\n' +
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
              '• Tunggu balasan admin\n' +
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
          `<@${i.user.id}> ` +
          (process.env.STAFF_ROLE_ID
            ? `<@&${process.env.STAFF_ROLE_ID}>`
            : ''),

        allowedMentions: {
          users: [i.user.id],
          roles: process.env.STAFF_ROLE_ID
            ? [process.env.STAFF_ROLE_ID]
            : []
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

  // izin staff

  if (!permitted(i)) {
    return i.reply({
      content: 'Hanya Admin atau Staff yang dapat menggunakan tombol ini.',
      ...ephemeral
    });
  }

 // panel management

  if ([
    'publish',
    'openrecruit',
    'closerecruit',
    'list'
  ].includes(action)) {

    // Publish Recruitment
    if (action === 'publish') {

      const embed = new EmbedBuilder()
        .setTitle('PANTIASUHAN • OPEN RECRUITMENT')
        .setDescription(
          'PANTIASUHAN sedang membuka recruitment anggota baru!\n\n' +
          'Untuk bergabung, silakan klik tombol **Open Ticket** di bawah.\n\n' +
          'Setelah ticket dibuat, kamu akan diminta mengisi formulir pendaftaran SA-MP.\n\n' +
          'Ticket bersifat private dan hanya dapat dilihat oleh kamu serta Staff.'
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

    // List Ticket (eror)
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

  // management ticket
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

// claim ticket (blm fix)

  if (action === 'claim') {

    await db.execute(
      `UPDATE recruitment_tickets
       SET claimed_by=?
       WHERE id=?`,
      [i.user.id, ticket.id]
    );

    return i.reply({
      content: `Ticket di-claim oleh <@${i.user.id}>.`,
      allowedMentions: {
        users: [i.user.id]
      }
    });
  }

  if (!['accept', 'reject', 'close'].includes(action)) return;

  await i.deferReply(ephemeral);

// acc member (role blm bisa)

  if (action === 'accept') {

    const member = await guild.members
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
          'Accepted recruitment ticket'
        );
      } catch (error) {
        return i.editReply(
          'Gagal memberikan role Member: ' + error.message
        );
      }
    }

    // Masukkan ke database Member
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

// update status (kdg eror kdg aman gatau knp)

  const status = {
    accept: 'accepted',
    reject: 'rejected',
    close: 'closed'
  }[action];

  await db.execute(
    `UPDATE recruitment_tickets
     SET status=?, reviewed_by=?, closed_at=NOW()
     WHERE id=?`,
    [status, i.user.id, ticket.id]
  );

  await i.editReply(
    `Ticket berhasil ditandai: ${status}.`
  );

  await i.channel.send({
    content:
      `Ticket **${status.toUpperCase()}** oleh <@${i.user.id}>.\n` +
      'Channel ticket akan ditutup.',

    allowedMentions: {
      users: [i.user.id]
    }
  });

  // Hapus channel setelah keputusan
  await i.channel.delete(
    `Recruitment ticket ${status}`
  ).catch(console.error);
}

module.exports = {
  panel,
  handle
};
