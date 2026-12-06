const http = require('node:http');
const { Client, Events, GatewayIntentBits } = require('discord.js');
const { loadConfig } = require('./src/config');
const { buildControlPanelPayload } = require('./src/ui/controls');
const { handleInteraction } = require('./src/handlers/interactionHandler');

const config = loadConfig();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    // Required later when wiring @discordjs/voice to track member voice states
    GatewayIntentBits.GuildVoiceStates,
  ],
});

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
  await postControlPanel(readyClient);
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
