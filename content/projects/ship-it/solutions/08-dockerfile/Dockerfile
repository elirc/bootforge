# Build: docker build -t pinboard .   (npm ci needs package-lock.json: npm install --package-lock-only)
# Run:   docker run --rm -p 3000:3000 -v pinboard-data:/data -e DATABASE_FILE=/data/notes.db pinboard

# A pinned major version and a small Debian variant: every build gets the same Node 22.
FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# Dependencies first: this layer is rebuilt only when package.json or the lockfile changes.
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Then the code, owned by the unprivileged user the official image provides.
COPY --chown=node:node src ./src

# Inside a container, 127.0.0.1 is the container itself; listen on every interface.
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000

USER node

HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# Exec form: node is process 1 and receives SIGTERM itself, so the graceful shutdown runs.
CMD ["node", "src/server.js"]
