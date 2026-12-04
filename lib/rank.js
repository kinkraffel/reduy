
const {
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits
} = require('discord.js');

const { permitted } = require('./auth');

async function changeRank(interaction, config) {
  if (!permitted(interaction)) {
    return interaction.reply({
      content: 'Hanya role tertentu yang bisa mengakses ini',
      flags: MessageFlags.Ephemeral
    });
  }

  const guild = interaction.guild;
  const user = interaction.options.getUser('anggota');
  const reason = interaction.options.getString('alasan');

  if (!guild) {
    return interaction.reply({
      content: 'Command hanya bisa digunakan di server.',
      flags: MessageFlags.Ephemeral
    });
  }

  const fromRoleId = process.env[config.fromEnv];
  const toRoleId = process.env[config.toEnv];

  if (!fromRoleId || !toRoleId) {
    return interaction.reply({
      content: `Variable ${config.fromEnv} atau ${config.toEnv} belum diatur di Railway.`,
      flags: MessageFlags.Ephemeral
    });
  }

  if (fromRoleId === toRoleId) {
    return interaction.reply({
      content: 'Role asal dan tujuan tidak boleh sama.',
      flags: MessageFlags.Ephemeral
    });
  }

  await interaction.deferReply({
    flags: MessageFlags.Ephemeral
  });

  try {
    const member = await guild.members.fetch(user.id);

    const fromRole = await guild.roles.fetch(fromRoleId);
    const toRole = await guild.roles.fetch(toRoleId);

    if (!fromRole || !toRole) {
      return interaction.editReply(
        'Role Trial atau Member tidak ditemukan.'
      );
    }

    const botMember = await guild.members.fetchMe();

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.editReply(
        'Bot membutuhkan permission Manage Roles.'
      );
    }

    if (
      botMember.roles.highest.comparePositionTo(fromRole) <= 0 ||
      botMember.roles.highest.comparePositionTo(toRole) <= 0
    ) {
      return interaction.editReply(
        'Role bot harus berada di atas role Trial dan Member.'
      );
    }

    if (
      member.roles.highest.comparePositionTo(botMember.roles.highest) >= 0
    ) {
      return interaction.editReply(
        'Bot tidak dapat mengubah role anggota ini karena posisi role-nya terlalu tinggi.'
      );
    }

    if (!member.roles.cache.has(fromRoleId)) {
      return interaction.editReply(
        `Anggota tersebut tidak memiliki role ${fromRole.name}.`
      );
    }

    if (member.roles.cache.has(toRoleId)) {
      return interaction.editReply(
        `Anggota tersebut sudah memiliki role ${toRole.name}.`
      );
    }

    // Tambahkan role baru terlebih dahulu
    await member.roles.add(
      toRole,
      `${config.action} by ${interaction.user.tag}: ${reason}`
    );

    try {
      // Hapus role lama
      await member.roles.remove(
        fromRole,
        `${config.action} by ${interaction.user.tag}: ${reason}`
      );
    } catch (error) {
      // Rollback jika penghapusan role lama gagal
      await member.roles.remove(toRole).catch(() => {});
      throw error;
    }

    // ======================================
    // ACCESS LOG / PROMOTE DEMOTE LOG
    // ======================================

    const logChannelId =
      process.env.PROMOTE_DEMOTE_LOG_CHANNEL_ID;

    let logSent = false;

    if (logChannelId) {
      try {
        const logChannel = await guild.channels.fetch(logChannelId);

        if (
          logChannel &&
          logChannel.isTextBased() &&
          logChannel.permissionsFor(botMember)?.has([
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks
          ])
        ) {
          const logEmbed = new EmbedBuilder()
            .setColor(config.color)
            .setTitle(`PANTIASUHAN • ${config.action.toUpperCase()} LOG`)
            .setDescription(
              `Perubahan role berhasil dilakukan.`
            )
            .addFields(
              {
                name: 'ANGGOTA',
                value: `<@${member.id}>`,
                inline: true
              },
              {
                name: 'ADMIN / STAFF',
                value: `<@${interaction.user.id}>`,
                inline: true
              },
              {
                name: 'ROLE LAMA',
                value: `<@&${fromRole.id}>`,
                inline: true
              },
              {
                name: 'ROLE BARU',
                value: `<@&${toRole.id}>`,
                inline: true
              },
              {
                name: 'ALASAN',
                value: reason.slice(0, 1024)
              }
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setFooter({
              text: 'PANTIASUHAN • COMMUNITY SYSTEM'
            })
            .setTimestamp();

          await logChannel.send({
            embeds: [logEmbed],
            allowedMentions: { parse: [] }
          });

          logSent = true;
        }
      } catch (error) {
        console.error('[PROMOTE DEMOTE LOG ERROR]', error);
      }
    }

    return interaction.editReply(
      `Berhasil ${config.successText}!\n\n` +
      `**Anggota:** ${member.user.tag}\n` +
      `**Role lama:** ${fromRole.name}\n` +
      `**Role baru:** ${toRole.name}\n` +
      `**Alasan:** ${reason}\n\n` +
      (logSent
        ? 'Log berhasil dikirim.'
        : 'Perubahan berhasil, tetapi log belum terkirim. Periksa konfigurasi channel log.')
    );

  } catch (error) {
    console.error('[RANK CHANGE ERROR]', error);

    return interaction.editReply(
      'Gagal mengubah role anggota. Periksa permission bot dan posisi role di server.'
    );
  }
}

module.exports = {
  changeRank
};
