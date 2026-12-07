FROM node:22-alpine

WORKDIR /app

# Install native ffmpeg and yt-dlp for reliable voice audio streaming on Alpine Linux
RUN apk add --no-cache ffmpeg yt-dlp python3

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev

# Copy bot source files
COPY index.js ./
COPY src ./src

ENV NODE_ENV=production

# Run as non-root user provided by the official Node image
USER node

CMD ["node", "index.js"]
