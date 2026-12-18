# Candidate image: exact Node version checked again at startup. Build only from clean staged source.
FROM node:24.24.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --chown=node:node backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node backend/ ./backend/
COPY --chown=node:node frontend/ ./frontend/
COPY --chown=node:node deployment-manifest.json ./deployment-manifest.json
ENV NOACARE_DEPLOYMENT_MANIFEST=/app/deployment-manifest.json
USER node
EXPOSE 10000
CMD ["node","backend/mongo-main/permanent-browser-render-server.cjs"]
