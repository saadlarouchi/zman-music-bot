const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  SlashCommandBuilder,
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
 * Slash command names supported by the bot.
 */
const COMMAND_NAMES = Object.freeze({
  PANEL: 'panel',
  MUSIC: 'music',
});

/**
 * Slash command definitions registered with Discord on startup.
 */
function buildSlashCommands() {
  return [
    new SlashCommandBuilder()
      .setName(COMMAND_NAMES.PANEL)
      .setDescription('Post the ZMAN HAYDALA music control panel in this channel'),
    new SlashCommandBuilder()
      .setName(COMMAND_NAMES.MUSIC)
      .setDescription('Post the ZMAN HAYDALA music control panel in this channel'),
  ].map((cmd) => cmd.toJSON());
}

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
 * Builds the ZMAN HAYDALA control panel message payload.
 *
 * @returns {{ embeds: EmbedBuilder[], components: ActionRowBuilder<ButtonBuilder>[] }}
 */
function buildControlPanelPayload() {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('ZMAN HAYDALA — Music Controls')
    .setDescription(
      'Join a voice channel and use the buttons below (or `/panel` anytime):\n' +
        '• **Play** — Enter a song link or search query\n' +
        '• **Skip** — Skip the current track\n' +
        '• **Stop** — Stop playback, clear the queue, and disconnect'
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
    .setPlaceholder('Paste a link or type a song name / artist')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(300);

  return new ModalBuilder()
    .setCustomId(CUSTOM_IDS.MODAL_PLAY)
    .setTitle('Play Music')
    .addComponents(new ActionRowBuilder().addComponents(queryInput));
}

module.exports = {
  COMMAND_NAMES,
  CUSTOM_IDS,
  buildControlPanelPayload,
  buildControlRow,
  buildPlayModal,
  buildSlashCommands,
};
