const http = require('node:http');
const { Client, Events, GatewayIntentBits } = require('discord.js');
const { loadConfig } = require('./src/config');
const { buildControlPanelPayload, buildSlashCommands } = require('./src/ui/controls');
const { handleInteraction } = require('./src/handlers/interactionHandler');
const { checkAudioDependencies, destroyAllSessions } = require('./src/music/player');

const config = loadConfig();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

/**
 * Registers slash commands (`/panel` and `/music`) in each connected guild so they
 * appear immediately in Discord without global cache propagation delays.
 *
 * @param {import('discord.js').Client<true>} readyClient
 */
async function registerSlashCommands(readyClient) {
  const commands = buildSlashCommands();

  try {
    // Clear any stale global commands so guilds never see duplicates.
    await readyClient.application.commands.set([]);
  } catch (error) {
    console.warn('Could not clear global application commands:', error.message);
  }

  for (const guild of readyClient.guilds.cache.values()) {
    try {
      await guild.commands.set(commands);
    } catch (error) {
      console.error(`Failed to register slash commands in guild ${guild.id}:`, error);
    }
  }
}

/**
 * Posts the music control message into the configured command channel once ready.
 *
 * @param {import('discord.js').Client<true>} readyClient
 */
async function postControlPanel(readyClient) {
  try {
    const channel = await readyClient.channels.fetch(config.commandChannelId);

    if (!channel || !channel.isTextBased() || channel.isDMBased()) {
      console.error(
        `COMMAND_CHANNEL_ID (${config.commandChannelId}) is not a valid server text channel.`
      );
      return;
    }

    await channel.send(buildControlPanelPayload());
    console.log(`Posted music control panel in #${channel.name} (${channel.id}).`);
  } catch (error) {
    console.error(
      `Failed to post control panel in channel ${config.commandChannelId}:`,
      error
    );
  }
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);

  const audioDeps = checkAudioDependencies();
  if (!audioDeps.ok) {
    console.warn(
      `Missing voice audio dependencies: ${audioDeps.missing.join(', ')}. ` +
        'Voice playback will report this until installed.'
    );
  }

  await registerSlashCommands(readyClient);
  await postControlPanel(readyClient);
});

client.on(Events.GuildCreate, async (guild) => {
  try {
    await guild.commands.set(buildSlashCommands());
  } catch (error) {
    console.error(`Failed to register slash commands on join for guild ${guild.id}:`, error);
  }
});

client.on(Events.InteractionCreate, handleInteraction);

/**
 * Optional HTTP health check server when `PORT` is set by a cloud host (e.g., Render Web Service).
 */
let healthServer = null;
if (config.port) {
  healthServer = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        botReady: client.isReady(),
      })
    );
  });

  healthServer.listen(config.port, () => {
    console.log(`Health check server listening on port ${config.port}`);
  });
}

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  destroyAllSessions();
  if (healthServer) {
    healthServer.close();
  }
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

client.login(config.discordToken).catch((error) => {
  console.error('Failed to log in to Discord:', error);
  process.exit(1);
});
