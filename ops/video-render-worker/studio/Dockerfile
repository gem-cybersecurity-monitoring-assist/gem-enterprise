# syntax=docker/dockerfile:1
# Development image; pin an approved base image digest before production.
FROM node:24-bookworm-slim AS editor
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates fonts-dejavu-core python3 \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /studio /state /private && chown node:node /studio /state /private
WORKDIR /studio
COPY --chown=node:node ops/video-render-worker/studio/studio.mjs ops/video-render-worker/studio/assemble.mjs ops/video-render-worker/studio/monitor.mjs ops/video-render-worker/studio/qualify.mjs ops/video-render-worker/studio/series.mjs ops/video-render-worker/studio/caption.mjs ops/video-render-worker/studio/voice.mjs ops/video-render-worker/studio/kokoro-local.py ops/video-render-worker/studio/acting.mjs ops/video-render-worker/studio/soulx-local.py ./
USER node
CMD ["node","monitor.mjs","run"]

# Optional canonical worker container. Use the repository's locked dependencies;
# do not execute app/Prisma setup scripts during image construction.
FROM node:24-bookworm-slim AS trusted-worker
WORKDIR /app
ENV COREPACK_HOME=/opt/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate && chmod -R a+rX /opt/corepack
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json ./
COPY scripts/video-render-worker.ts scripts/
COPY src/lib/video/comfyui.ts src/lib/video/
COPY src/lib/video/worker-runtime/ src/lib/video/worker-runtime/
COPY ops/video-render-worker/studio/worker-entrypoint.sh /app/worker-entrypoint.sh
RUN mkdir -p /var/lib/gem-video-render-worker && chown node:node /var/lib/gem-video-render-worker \
    && chmod 0555 /app/worker-entrypoint.sh
ENV COREPACK_ENABLE_NETWORK=0
USER node
ENTRYPOINT ["/app/worker-entrypoint.sh"]
