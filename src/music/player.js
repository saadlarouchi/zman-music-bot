const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { PermissionsBitField } = require('discord.js');
const {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
} = require('@discordjs/voice');
const ytdl = require('@distube/ytdl-core');
const ytSearch = require('yt-search');

// Configure bundled static FFmpeg binary when system ffmpeg is not on PATH.
let bundledFfmpegPath = null;
try {
  bundledFfmpegPath = require('ffmpeg-static');
  if (bundledFfmpegPath && !process.env.FFMPEG_PATH && !hasBinaryOnPath('ffmpeg')) {
    process.env.FFMPEG_PATH = bundledFfmpegPath;
  }
} catch {
  bundledFfmpegPath = null;
}

const IDLE_DISCONNECT_MS = 2 * 60 * 1000;
const DIRECT_AUDIO_EXT_RE = /\.(mp3|ogg|opus|wav|flac|m4a|aac|webm)(\?.*)?$/i;

/**
 * Per-guild playback sessions:
 * Map<guildId, {
 *   guildId: string,
 *   voiceChannelId: string,
 *   connection: import('@discordjs/voice').VoiceConnection,
 *   player: import('@discordjs/voice').AudioPlayer,
 *   queue: Array<object>,
 *   currentTrack: object | null,
 *   currentProcess: import('node:child_process').ChildProcess | null,
 *   idleTimer: NodeJS.Timeout | null,
 * }>
 */
const guildSessions = new Map();

function hasBinaryOnPath(command) {
  const probe = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(probe, [command], { stdio: 'ignore' });
  return result.status === 0;
}

/**
 * Checks whether required host audio dependencies (FFmpeg and an Opus encoder) are available.
 *
 * @returns {{ ok: boolean, ffmpegAvailable: boolean, opusAvailable: boolean, ytDlpAvailable: boolean, missing: string[] }}
 */
function checkAudioDependencies() {
  const ffmpegAvailable = Boolean(
    hasBinaryOnPath('ffmpeg') ||
      (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) ||
      (bundledFfmpegPath && fs.existsSync(bundledFfmpegPath))
  );

  let opusAvailable = false;
  for (const pkg of ['@discordjs/opus', 'opusscript']) {
    try {
      require.resolve(pkg);
      opusAvailable = true;
      break;
    } catch {
      // Try next opus package
    }
  }

  const ytDlpAvailable = hasBinaryOnPath('yt-dlp');
  const missing = [];
  if (!ffmpegAvailable) missing.push('FFmpeg');
  if (!opusAvailable) missing.push('Opus encoder (opusscript or @discordjs/opus)');

  return {
    ok: missing.length === 0,
    ffmpegAvailable,
    opusAvailable,
    ytDlpAvailable,
    missing,
  };
}

function clearIdleTimer(session) {
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }
}

function killActiveProcess(session) {
  if (session.currentProcess) {
    try {
      session.currentProcess.kill('SIGKILL');
    } catch {
      // Process already exited
    }
    session.currentProcess = null;
  }
}

function cleanupGuildSession(guildId) {
  const session = guildSessions.get(guildId);
  if (!session) return;

  clearIdleTimer(session);
  killActiveProcess(session);
  session.queue = [];
  session.currentTrack = null;

  try {
    session.player.stop(true);
  } catch {
    // Ignore player teardown errors
  }

  try {
    if (session.connection.state.status !== VoiceConnectionStatus.Destroyed) {
      session.connection.destroy();
    }
  } catch {
    // Ignore connection teardown errors
  }

  guildSessions.delete(guildId);
}

/**
 * Resolves a user query (URL or search keywords) into a playable track object.
 *
 * @param {string} query
 * @param {string} requestedBy
 * @param {boolean} ytDlpAvailable
 * @returns {Promise<{ ok: boolean, track?: { title: string, url: string, source: 'direct' | 'youtube' | 'yt-dlp', requestedBy: string }, message?: string }>}
 */
async function resolveTrack(query, requestedBy, ytDlpAvailable) {
  const isUrl = /^https?:\/\//i.test(query);

  if (isUrl) {
    if (DIRECT_AUDIO_EXT_RE.test(query)) {
      const cleanName = query.split('/').pop()?.split('?')[0] || 'Audio Stream';
      return {
        ok: true,
        track: {
          title: cleanName,
          url: query,
          source: 'direct',
          requestedBy,
        },
      };
    }

    if (ytdl.validateURL(query)) {
      let title = query;
      try {
        const info = await ytdl.getBasicInfo(query);
        title = info?.videoDetails?.title || query;
      } catch {
        // Fallback to URL as display title if metadata lookup is throttled
      }

      return {
        ok: true,
        track: {
          title,
          url: query,
          source: 'youtube',
          requestedBy,
        },
      };
    }

    if (ytDlpAvailable) {
      return {
        ok: true,
        track: {
          title: query,
          url: query,
          source: 'yt-dlp',
          requestedBy,
        },
      };
    }

    return {
      ok: true,
      track: {
        title: query,
        url: query,
        source: 'direct',
        requestedBy,
      },
    };
  }

  const searchResult = await ytSearch(query);
  const video = searchResult?.videos?.[0];
  if (!video || !video.url) {
    return {
      ok: false,
      message: `No playable results found for **${query}**.`,
    };
  }

  return {
    ok: true,
    track: {
      title: video.title || query,
      url: video.url,
      source: 'youtube',
      requestedBy,
    },
  };
}

/**
 * Creates an AudioResource for the given resolved track.
 *
 * @param {object} session
 * @param {{ title: string, url: string, source: 'direct' | 'youtube' | 'yt-dlp' }} track
 * @param {boolean} ytDlpAvailable
 * @returns {import('@discordjs/voice').AudioResource}
 */
function createTrackResource(session, track, ytDlpAvailable) {
  if (track.source === 'direct') {
    return createAudioResource(track.url, {
      inputType: StreamType.Arbitrary,
    });
  }

  if (ytDlpAvailable) {
    const child = spawn(
      'yt-dlp',
      [
        '-o',
        '-',
        '-f',
        'bestaudio/best',
        '--no-playlist',
        '--no-warnings',
        '--quiet',
        track.url,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    session.currentProcess = child;

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) {
        console.warn(`[yt-dlp] ${text}`);
      }
    });

    child.once('close', () => {
      if (session.currentProcess === child) {
        session.currentProcess = null;
      }
    });

    return createAudioResource(child.stdout, {
      inputType: StreamType.Arbitrary,
    });
  }

  const stream = ytdl(track.url, {
    filter: 'audioonly',
    quality: 'highestaudio',
    highWaterMark: 1 << 25,
  });

  return createAudioResource(stream, {
    inputType: StreamType.Arbitrary,
  });
}

/**
 * Plays the next track in a guild session queue, or starts the idle disconnect timer.
 *
 * @param {object} session
 */
async function playNextTrack(session) {
  clearIdleTimer(session);
  killActiveProcess(session);

  const nextTrack = session.queue.shift();
  if (!nextTrack) {
    session.currentTrack = null;
    session.idleTimer = setTimeout(() => {
      cleanupGuildSession(session.guildId);
    }, IDLE_DISCONNECT_MS);
    return;
  }

  session.currentTrack = nextTrack;
  const { ytDlpAvailable } = checkAudioDependencies();

  try {
    const resource = createTrackResource(session, nextTrack, ytDlpAvailable);
    session.player.play(resource);
  } catch (error) {
    console.error(`Failed to start track "${nextTrack.title}":`, error);
    session.currentTrack = null;
    await playNextTrack(session);
  }
}

/**
 * Joins or reuses the voice connection and AudioPlayer for a guild.
 *
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').VoiceBasedChannel} voiceChannel
 */
async function ensureGuildSession(guild, voiceChannel) {
  let session = guildSessions.get(guild.id);

  if (session) {
    if (
      session.voiceChannelId !== voiceChannel.id &&
      (session.currentTrack || session.queue.length > 0)
    ) {
      return {
        ok: false,
        message: 'I am already playing in another voice channel. Join that channel or click **Stop** first.',
      };
    }

    if (session.voiceChannelId === voiceChannel.id) {
      try {
        await entersState(session.connection, VoiceConnectionStatus.Ready, 15_000);
        return { ok: true, session };
      } catch {
        cleanupGuildSession(guild.id);
      }
    } else {
      cleanupGuildSession(guild.id);
    }
  }

  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true,
  });

  const player = createAudioPlayer({
    behaviors: {
      noSubscriber: NoSubscriberBehavior.Pause,
    },
  });

  session = {
    guildId: guild.id,
    voiceChannelId: voiceChannel.id,
    connection,
    player,
    queue: [],
    currentTrack: null,
    currentProcess: null,
    idleTimer: null,
  };

  guildSessions.set(guild.id, session);
  connection.subscribe(player);

  player.on(AudioPlayerStatus.Idle, () => {
    playNextTrack(session).catch((err) => {
      console.error('Error advancing queue:', err);
    });
  });

  player.on('error', (error) => {
    console.error('Audio player error:', error);
    playNextTrack(session).catch((err) => {
      console.error('Error recovering after audio player failure:', err);
    });
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      cleanupGuildSession(guild.id);
    }
  });

  connection.on(VoiceConnectionStatus.Destroyed, () => {
    if (guildSessions.get(guild.id) === session) {
      clearIdleTimer(session);
      killActiveProcess(session);
      guildSessions.delete(guild.id);
    }
  });

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 15_000);
  } catch (error) {
    cleanupGuildSession(guild.id);
    console.error('Voice connection failed to reach Ready state:', error);
    return {
      ok: false,
      message: 'Could not connect to your voice channel in time. Please try again.',
    };
  }

  return { ok: true, session };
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
      message: 'Playback controls can only be used inside a Discord server.',
    };
  }

  const voiceChannel = member?.voice?.channel ?? null;
  if (!voiceChannel) {
    return {
      ok: false,
      message: 'Join a voice channel first, then click **Play**.',
    };
  }

  const botMember = guild.members.me;
  if (botMember) {
    const perms = voiceChannel.permissionsFor(botMember);
    if (
      !perms?.has(PermissionsBitField.Flags.ViewChannel) ||
      !perms?.has(PermissionsBitField.Flags.Connect) ||
      !perms?.has(PermissionsBitField.Flags.Speak)
    ) {
      return {
        ok: false,
        message: `I need **View Channel**, **Connect**, and **Speak** permissions in **${voiceChannel.name}**.`,
      };
    }
  }

  const deps = checkAudioDependencies();
  if (!deps.ok) {
    return {
      ok: false,
      message:
        `Audio playback is unavailable on this host because **${deps.missing.join(' and ')}** ` +
        'could not be found. Run `npm install` (or install FFmpeg/Opus) on the host and restart the bot.',
    };
  }

  const resolved = await resolveTrack(query, member?.id ?? 'unknown', deps.ytDlpAvailable);
  if (!resolved.ok || !resolved.track) {
    return {
      ok: false,
      message: resolved.message || 'Could not resolve that track.',
    };
  }

  const sessionResult = await ensureGuildSession(guild, voiceChannel);
  if (!sessionResult.ok || !sessionResult.session) {
    return {
      ok: false,
      message: sessionResult.message,
    };
  }

  const { session } = sessionResult;
  const shouldStartImmediately =
    !session.currentTrack && session.player.state.status === AudioPlayerStatus.Idle;

  session.queue.push(resolved.track);

  if (shouldStartImmediately) {
    await playNextTrack(session);
    try {
      await entersState(session.player, AudioPlayerStatus.Playing, 10_000);
      return {
        ok: true,
        message: `Now playing **${resolved.track.title}** in **${voiceChannel.name}**.`,
      };
    } catch {
      return {
        ok: false,
        message:
          `Tried to play **${resolved.track.title}**, but the audio stream failed to start. ` +
          'Try another link or search query (or install `yt-dlp` on the host if YouTube blocked the stream).',
      };
    }
  }

  return {
    ok: true,
    message: `Added **${resolved.track.title}** to the queue (position #${session.queue.length}).`,
  };
}

/**
 * Handles a Skip button action for the current guild.
 *
 * @param {{ guild: import('discord.js').Guild | null, member: import('discord.js').GuildMember | null }} params
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
async function skipTrack({ guild, member }) {
  if (!guild) {
    return {
      ok: false,
      message: 'Skip can only be used inside a Discord server.',
    };
  }

  const session = guildSessions.get(guild.id);
  if (!session || !session.currentTrack) {
    return {
      ok: false,
      message: 'Nothing is currently playing.',
    };
  }

  const memberChannelId = member?.voice?.channelId ?? null;
  if (memberChannelId !== session.voiceChannelId) {
    return {
      ok: false,
      message: 'Join the active voice channel to skip tracks.',
    };
  }

  const skippedTitle = session.currentTrack.title;
  const nextTitle = session.queue[0]?.title ?? null;

  killActiveProcess(session);
  session.player.stop();

  return {
    ok: true,
    message: nextTitle
      ? `Skipped **${skippedTitle}**. Up next: **${nextTitle}**.`
      : `Skipped **${skippedTitle}**. The queue is now empty.`,
  };
}

/**
 * Handles a Stop button action for the current guild.
 *
 * @param {{ guild: import('discord.js').Guild | null, member: import('discord.js').GuildMember | null }} params
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
async function stopPlayback({ guild, member }) {
  if (!guild) {
    return {
      ok: false,
      message: 'Stop can only be used inside a Discord server.',
    };
  }

  const session = guildSessions.get(guild.id);
  if (!session) {
    return {
      ok: false,
      message: 'Nothing is currently playing.',
    };
  }

  const memberChannelId = member?.voice?.channelId ?? null;
  if (memberChannelId && memberChannelId !== session.voiceChannelId) {
    return {
      ok: false,
      message: 'Join the active voice channel to stop playback.',
    };
  }

  cleanupGuildSession(guild.id);

  return {
    ok: true,
    message: 'Stopped playback, cleared the queue, and disconnected from the voice channel.',
  };
}

/**
 * Cleans up all active voice connections and child processes on bot shutdown.
 */
function destroyAllSessions() {
  for (const guildId of [...guildSessions.keys()]) {
    cleanupGuildSession(guildId);
  }
}

module.exports = {
  checkAudioDependencies,
  destroyAllSessions,
  playTrack,
  skipTrack,
  stopPlayback,
};
