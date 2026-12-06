const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');

/**
 * Centralized interaction custom IDs shared between UI builders and handlers.
 */
const CUSTOM_IDS = Object.freeze({
  BTN_PLAY: 'music_play',
  BTN_SKIP: 'music_skip',
  BTN_STOP: 'music_stop',
  MODAL_PLAY: 'music_play_modal',
  INPUT_SONG_QUERY: 'music_song_query',
});

/**
 * Builds the action row containing the Play, Skip, and Stop control buttons.
 *
 * @returns {ActionRowBuilder<ButtonBuilder>}
 */
function buildControlRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(CUSTOM_IDS.BTN_PLAY)
      .setLabel('Play')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(CUSTOM_IDS.BTN_SKIP)
      .setLabel('Skip')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(CUSTOM_IDS.BTN_STOP)
      .setLabel('Stop')
      .setStyle(ButtonStyle.Danger)
  );
}

/**
 * Builds the message payload posted in the configured command channel.
 *
 * @returns {{ embeds: EmbedBuilder[], components: ActionRowBuilder<ButtonBuilder>[] }}
 */
function buildControlPanelPayload() {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Music Controls')
    .setDescription(
      'Use the buttons below to control music playback:\n' +
        '• **Play** — Submit a song link or search query\n' +
        '• **Skip** — Skip the current track\n' +
        '• **Stop** — Stop playback and clear the queue'
    );

  return {
    embeds: [embed],
    components: [buildControlRow()],
  };
}

/**
 * Builds the modal shown when a user clicks the Play button.
 *
 * @returns {ModalBuilder}
 */
function buildPlayModal() {
  const queryInput = new TextInputBuilder()
    .setCustomId(CUSTOM_IDS.INPUT_SONG_QUERY)
    .setLabel('Song link or search query')
    .setPlaceholder('Paste a URL or type a song name / artist')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(300);

  return new ModalBuilder()
    .setCustomId(CUSTOM_IDS.MODAL_PLAY)
    .setTitle('Play Music')
    .addComponents(new ActionRowBuilder().addComponents(queryInput));
}

module.exports = {
  CUSTOM_IDS,
  buildControlRow,
  buildControlPanelPayload,
  buildPlayModal,
};
