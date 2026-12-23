FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core fontconfig ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node server.mjs package.json ./
COPY --chown=node:node index.html app.js style.css manifest.webmanifest icon.png ./public/
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000 SPORTORA_PUBLIC_DEMO=1
EXPOSE 10000
CMD ["node", "server.mjs"]
