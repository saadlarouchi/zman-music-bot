# zman-music-bot

A modular Discord music bot built with `discord.js` and `@discordjs/voice`.

## Using in Discord

1. Join any voice channel in your Discord server.
2. Open the control panel posted automatically in `COMMAND_CHANNEL_ID` on startup, or run `/panel` (or `/music`) in any text channel to summon it anytime.
3. Use the buttons directly inside Discord:
   - **Play** — Opens a modal for a song link or search query, joins your voice channel, and plays or queues the track.
   - **Skip** — Skips the current track and advances to the next queued song.
   - **Stop** — Stops playback, clears the queue, and disconnects from the voice channel.

## Hosting Setup

1. Install dependencies:
   ```bash
   npm install
   ```
   *(Includes `opusscript`, `ffmpeg-static`, `@distube/ytdl-core`, and `yt-search`. Installing `yt-dlp` on Linux hosts/Docker is also supported automatically.)*
2. Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
   ```env
   DISCORD_TOKEN=your_bot_token_here
   COMMAND_CHANNEL_ID=your_text_channel_id_here
   ```
3. Run locally (`npm start`) or via PM2 / Docker (`pm2 start ecosystem.config.cjs` / `Dockerfile`).
