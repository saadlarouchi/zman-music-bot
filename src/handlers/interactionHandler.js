const { MessageFlags } = require('discord.js');
const { CUSTOM_IDS, buildPlayModal } = require('../ui/controls');
const { playTrack, skipTrack, stopPlayback } = require('../music/player');

/**
 * Sends an ephemeral reply (visible only to the user who triggered the interaction).
 *
 * @param {import('discord.js').RepliableInteraction} interaction
 * @param {string} content
 */
async function replyEphemeral(interaction, content) {
  const payload = {
    content,
    flags: MessageFlags.Ephemeral,
  };

  if (interaction.replied || interaction.deferred) {
    await interaction.followUp(payload);
    return;
  }

  await interaction.reply(payload);
}

/**
 * Routes button clicks and modal submissions for the music control panel.
 *
 * @param {import('discord.js').Interaction} interaction
 */
async function handleInteraction(interaction) {
  try {
    if (interaction.isButton()) {
      switch (interaction.customId) {
        case CUSTOM_IDS.BTN_PLAY: {
          await interaction.showModal(buildPlayModal());
          return;
        }
        case CUSTOM_IDS.BTN_SKIP: {
          const result = await skipTrack({
            guild: interaction.guild,
            member: interaction.member,
          });
          await replyEphemeral(interaction, result.message);
          return;
        }
        case CUSTOM_IDS.BTN_STOP: {
          const result = await stopPlayback({
            guild: interaction.guild,
            member: interaction.member,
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

      const result = await playTrack({
        guild: interaction.guild,
        member: interaction.member,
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
