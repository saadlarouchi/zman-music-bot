FROM node:22-alpine

WORKDIR /app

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
