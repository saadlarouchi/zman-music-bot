const fs = require('node:fs');
const path = require('node:path');

/**
 * Loads environment variables from a local `.env` file when present (Node >= 20.12).
 * Cloud hosts (Render, Railway, etc.) inject environment variables directly, so a
 * missing `.env` file is silently ignored.
 */
function loadLocalEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

/**
 * Reads and validates required runtime configuration from `process.env`.
 * Throws an explicit error if required secrets or channel IDs are missing.
 *
 * @returns {{ discordToken: string, commandChannelId: string, port: number | null }}
 */
function loadConfig() {
  loadLocalEnvFile();

  const discordToken = process.env.DISCORD_TOKEN?.trim();
  const commandChannelId = process.env.COMMAND_CHANNEL_ID?.trim();
  const rawPort = process.env.PORT?.trim();

  const missing = [];
  if (!discordToken) missing.push('DISCORD_TOKEN');
  if (!commandChannelId) missing.push('COMMAND_CHANNEL_ID');

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Copy .env.example to .env locally or configure them in your hosting provider.'
    );
  }

  let port = null;
  if (rawPort) {
    const parsedPort = Number(rawPort);
    if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
      throw new Error(`Invalid PORT environment variable: "${rawPort}"`);
    }
    port = parsedPort;
  }

  return {
    discordToken,
    commandChannelId,
    port,
  };
}

module.exports = {
  loadConfig,
};
