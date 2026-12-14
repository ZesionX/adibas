# Production image for the API (also used by the one-off seed job).
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY scripts ./scripts
RUN mkdir -p bench && chown node:node bench

# Run as the unprivileged "node" user that ships with the official image.
USER node
EXPOSE 4000
CMD ["node", "src/server.js"]
