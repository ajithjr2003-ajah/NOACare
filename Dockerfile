FROM node:24.24.0-bookworm-slim AS build
WORKDIR /app
COPY backend ./backend
COPY frontend ./frontend
RUN cd backend && npm ci --ignore-scripts --no-audit --no-fund
RUN cd frontend && npm ci --no-audit --no-fund
ENV VITE_API_URL=/api VITE_NOACARE_DEPLOYMENT_SCOPE=india-only VITE_NOACARE_PILOT_MODE=false
RUN cd frontend && npm run build
FROM mongo:8.0
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=build /app/backend ./backend
COPY --from=build /app/frontend/src ./frontend/src
COPY --from=build /app/frontend/package.json ./frontend/package.json
COPY --from=build /app/frontend/dist ./frontend/dist
COPY cloud ./cloud
USER mongodb
# Fail during build if the copied Node runtime or required server modules are unusable.
RUN node --version && mongosh --version && node -e "require('./backend/node_modules/mongodb'); require('./backend/mongo-main/production-http.cjs'); require('./cloud/startup-bootstrap.cjs'); require('./cloud/cloud-gateway.cjs')"
ENV PORT=10000
EXPOSE 10000
ENTRYPOINT ["node","/app/cloud/start.cjs"]
