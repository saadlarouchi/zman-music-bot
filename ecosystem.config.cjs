/**
 * PM2 ecosystem configuration for running the bot 24/7 on a Linux VPS.
 * Secrets (DISCORD_TOKEN, COMMAND_CHANNEL_ID) are read from `.env` or host env vars.
 */
module.exports = {
  apps: [
    {
      name: 'zman-music-bot',
      script: 'index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 5000,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
