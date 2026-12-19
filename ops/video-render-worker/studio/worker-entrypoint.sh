#!/bin/sh
set -eu
umask 077
if [ "$#" -eq 1 ] && [ "$1" = "--check" ]; then
  exec pnpm exec tsx scripts/video-render-worker.ts --check
fi
if [ "$#" -ne 0 ]; then
  echo 'TRUSTED_WORKER_ARGUMENTS_INVALID' >&2
  exit 64
fi
if [ "${GEM_STUDIO_TRUSTED_WORKER_ENABLED:-false}" != true ]; then
  echo 'TRUSTED_WORKER_DISABLED' >&2
  exit 78
fi
exec pnpm exec tsx scripts/video-render-worker.ts
