# The whole site in one image. SITE_URL is baked into some pages, so it must be the real address when building.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY sdk/package.json sdk/
RUN npm ci --no-audit --no-fund
COPY . .
ARG SITE_URL STANDALONE
RUN test -n "$SITE_URL" && SITE_URL=$SITE_URL STANDALONE=$STANDALONE npm run build && mkdir -p /data && chown -R node:node /data .next
ENV NODE_ENV=production STORAGE_DIR=/data
USER node
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
