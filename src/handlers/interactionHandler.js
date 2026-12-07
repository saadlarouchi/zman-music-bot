const { MessageFlags } = require('discord.js');
const {
  COMMAND_NAMES,
  CUSTOM_IDS,
  buildControlPanelPayload,
  buildPlayModal,
} = require('../ui/controls');
const { playTrack, skipTrack, stopPlayback } = require('../music/player');

/**
 * Sends or edits an ephemeral reply (visible only to the triggering user).
 *
 * @param {import('discord.js').RepliableInteraction} interaction
 * @param {string} content
 */
async function replyEphemeral(interaction, content) {
  if (interaction.deferred) {
    await interaction.editReply({ content });
    return;
  }

  if (interaction.replied) {
    await interaction.followUp({
      content,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.reply({
    content,
    flags: MessageFlags.Ephemeral,
  });
}

/**
 * Resolves the GuildMember for the current interaction cleanly.
 *
 * @param {import('discord.js').Interaction} interaction
 * @returns {Promise<import('discord.js').GuildMember | null>}
 */
async function resolveMember(interaction) {
  if (!interaction.guild) return null;
  if (interaction.member && 'voice' in interaction.member) {
    return interaction.member;
  }
  try {
    return await interaction.guild.members.fetch(interaction.user.id);
  } catch {
    return null;
  }
}

/**
 * Routes slash commands, button clicks, and modal submissions.
 *
 * @param {import('discord.js').Interaction} interaction
 */
async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand()) {
      if (
        interaction.commandName === COMMAND_NAMES.PANEL ||
        interaction.commandName === COMMAND_NAMES.MUSIC
      ) {
        if (!interaction.guild) {
          await replyEphemeral(
            interaction,
            'Music controls can only be used inside a Discord server.'
          );
          return;
        }

        await interaction.reply(buildControlPanelPayload());
      }
      return;
    }

    if (interaction.isButton()) {
      switch (interaction.customId) {
        case CUSTOM_IDS.BTN_PLAY: {
          await interaction.showModal(buildPlayModal());
          return;
        }
        case CUSTOM_IDS.BTN_SKIP: {
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const member = await resolveMember(interaction);
          const result = await skipTrack({
            guild: interaction.guild,
            member,
          });
          await replyEphemeral(interaction, result.message);
          return;
        }
        case CUSTOM_IDS.BTN_STOP: {
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const member = await resolveMember(interaction);
          const result = await stopPlayback({
            guild: interaction.guild,
            member,
          });
          await replyEphemeral(interaction, result.message);
          return;
        }
        default:
          return;
      }
    }

    if (interaction.isModalSubmit() && interaction.customId === CUSTOM_IDS.MODAL_PLAY) {
      const query = interaction.fields
        .getTextInputValue(CUSTOM_IDS.INPUT_SONG_QUERY)
        .trim();

      if (!query) {
        await replyEphemeral(interaction, 'Please provide a song link or search query.');
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const member = await resolveMember(interaction);
      const result = await playTrack({
        guild: interaction.guild,
        member,
        query,
      });
      await replyEphemeral(interaction, result.message);
    }
  } catch (error) {
    console.error('Failed to handle interaction:', error);
    if (interaction.isRepliable()) {
      try {
        await replyEphemeral(
          interaction,
          'Something went wrong while processing that action.'
        );
      } catch (replyError) {
        console.error('Failed to send error reply:', replyError);
      }
    }
  }
}

module.exports = {
  handleInteraction,
};
