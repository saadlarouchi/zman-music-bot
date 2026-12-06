/**
 * Music playback service module.
 *
 * This module isolates guild playback state and voice/audio logic from Discord
 * UI and interaction routing so `@discordjs/voice` streaming can be wired in
 * cleanly without modifying `index.js` or the button/modal handlers.
 *
 * When wiring real audio playback later, import from `@discordjs/voice`:
 *   const {
 *     joinVoiceChannel,
 *     createAudioPlayer,
 *     createAudioResource,
 *     AudioPlayerStatus,
 *     NoSubscriberBehavior,
 *   } = require('@discordjs/voice');
 */

// Per-guild playback state: Map<guildId, { queue: Array, currentTrack: object | null, connection: object | null, player: object | null }>
const guildSessions = new Map();

/**
 * Returns the existing playback session for a guild, or initializes a new one.
 *
 * @param {string} guildId
 * @returns {{ queue: Array<{ query: string, requestedBy: string }>, currentTrack: object | null, connection: object | null, player: object | null }}
 */
function getOrCreateGuildSession(guildId) {
  if (!guildSessions.has(guildId)) {
    guildSessions.set(guildId, {
      queue: [],
      currentTrack: null,
      connection: null,
      player: null,
    });
  }
  return guildSessions.get(guildId);
}

/**
 * Handles a Play request submitted from the Play modal.
 *
 * @param {{ guild: import('discord.js').Guild | null, member: import('discord.js').GuildMember | null, query: string }} params
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
async function playTrack({ guild, member, query }) {
  if (!guild) {
    return {
      ok: false,
      message: 'Playback controls can only be used inside a server.',
    };
  }

  const session = getOrCreateGuildSession(guild.id);
  const voiceChannel = member?.voice?.channel ?? null;

  session.queue.push({
    query,
    requestedBy: member?.id ?? 'unknown',
  });

  // TODO: Wire `@discordjs/voice` playback here:
  // 1. Ensure `voiceChannel` is present (or prompt the user to join one).
  // 2. Connect via `joinVoiceChannel({ channelId: voiceChannel.id, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator })`.
  // 3. Create/reuse an `AudioPlayer` (`createAudioPlayer`), subscribe the connection, and
  //    resolve `query` into an `AudioResource` (`createAudioResource`) to start playing.

  const channelNote = voiceChannel
    ? ` (voice channel: **${voiceChannel.name}**)`
    : ' (join a voice channel once audio streaming is connected)';

  return {
    ok: true,
    message: `Queued **${query}**${channelNote}.`,
  };
}

/**
 * Handles a Skip button action for the current guild.
 *
 * @param {{ guild: import('discord.js').Guild | null, member: import('discord.js').GuildMember | null }} params
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
async function skipTrack({ guild }) {
  if (!guild) {
    return {
      ok: false,
      message: 'Skip can only be used inside a server.',
    };
  }

  const session = getOrCreateGuildSession(guild.id);

  // TODO: Wire `@discordjs/voice` skip logic here:
  // Stop the active `AudioPlayer` (`session.player?.stop()`) so the Idle listener
  // advances to the next track in `session.queue`.
  const skipped = session.queue.shift();

  return {
    ok: true,
    message: skipped
      ? `Skipped **${skipped.query}**.`
      : 'Skip triggered. No active track is currently playing.',
  };
}

/**
 * Handles a Stop button action for the current guild.
 *
 * @param {{ guild: import('discord.js').Guild | null, member: import('discord.js').GuildMember | null }} params
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
async function stopPlayback({ guild }) {
  if (!guild) {
    return {
      ok: false,
      message: 'Stop can only be used inside a server.',
    };
  }

  const session = guildSessions.get(guild.id);
  if (session) {
    session.queue = [];
    session.currentTrack = null;

    // TODO: Wire `@discordjs/voice` teardown here:
    // session.player?.stop(true);
    // session.connection?.destroy();
    guildSessions.delete(guild.id);
  }

  return {
    ok: true,
    message: 'Stopped playback and cleared the queue.',
  };
}

module.exports = {
  getOrCreateGuildSession,
  playTrack,
  skipTrack,
  stopPlayback,
};
