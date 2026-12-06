# zman-music-bot

A modular Discord music control bot built with `discord.js` and `@discordjs/voice`.

## Features

- Posts a music control panel in `COMMAND_CHANNEL_ID` on startup with three buttons:
  - **Play** — opens a modal asking for a song link or search query and replies ephemerally.
  - **Skip** — triggers skip logic and replies ephemerally.
  - **Stop** — triggers stop logic and replies ephemerally.
- Clean separation between configuration (`src/config.js`), UI builders (`src/ui/controls.js`), interaction routing (`src/handlers/interactionHandler.js`), and playback state (`src/music/player.js`) so `@discordjs/voice` audio streaming can be wired in cleanly.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your values:
   ```env
   DISCORD_TOKEN=your_bot_token_here
   COMMAND_CHANNEL_ID=your_text_channel_id_here
   ```
3. Start the bot:
   ```bash
   npm start
   ```

## Cloud & VPS Hosting

- Never commit `.env` (already listed in `.gitignore` and `.dockerignore`).
- **Docker / Container Hosts (Render, Hugging Face Spaces Docker, etc.):** Use the included `Dockerfile` and set `DISCORD_TOKEN`, `COMMAND_CHANNEL_ID`, and (when required by the host) `PORT` in environment variables/secrets.
- **Linux VPS with PM2:** Use `ecosystem.config.cjs`:
  ```bash
  pm2 start ecosystem.config.cjs
  pm2 save
  pm2 startup
  ```
