# GEM studio toolchain preparation (isolated, disabled by default)

This extends the existing trusted video worker; it does not replace it, duplicate the
database or add a publishing queue. It is local operator/agent tooling on Node 24.
No server changes, model downloads, purchases, GPU allocations or uploads are
triggered by this package. Keep it outside client-facing surfaces.

## First operational stage

- Run `node ops/video-render-worker/studio/studio.mjs check [profile.json]` on the
  owner-approved studio host. This probes local Ollama model inventory,
  ComfyUI system statistics and configured node/input bindings, Docker, NVIDIA,
  FFmpeg and ffprobe. Available is **dependency signal**, never rendering success.
- Use a locally hosted Ollama qwen3:8b model (no cloud routing; owner confirms
  server configuration and GPU/host spending). Change GEM_STUDIO_QWEN_MODEL to a
  supported locally installed Qwen3 tag if needed. Local model inventory must
  include the tag, a digest, a positive size and no explicit remote marker.
  The tool uses numeric loopback HTTP endpoints only and rejects redirects.
  A loopback proxy could still forward elsewhere; configure Ollama to disable cloud.
- Set GEM_STUDIO_PREP_ENABLED=true **only on the authorized host** to allow
  planning and preparation. Copy brief.example.json outside the repo to a
  private directory, replace the fictional cast descriptions and reference
  filenames with original approved references, and retain the previous episode
  carryOut in the next brief. Each brief specifies a tenant and series; this
  utility is not an authentication or tenant-isolation boundary.
- `node ops/video-render-worker/studio/studio.mjs plan brief.json draft.json`
  calls Ollama using structured JSON output, validates the model response,
  keeps every shot bounded to five seconds, requires two members of the fixed
  cast, and returns a draft requiring review. It reuses a matching existing
  output, never overwrites a different draft; run one planner per episode.
- Install the official Kandinsky 6 ComfyUI extension and required weights on
  the approved machine. Use the official image-to-video+audio template, select
  Lite Distill instead of default Pro, set the beautifier off to preserve exact
  dialogue, choose portrait dimensions and provide approved reference images
  in ComfyUI's input directory. The complete workflow and checkpoint inventory
  must be checked on real hardware before generation. Do not assume auto-download
  selects Lite or that 16/24 GB guarantees speed or output quality.
- Export a trusted API-format workflow. Wrap that JSON in a local profile:
  engine="kandinsky6-lite", workflow=<exported graph>, video/audio/image/seed
  each {nodeId:"<actual exported node id>",input:"<actual literal input name>"}.
  No hardcoded or guessed workflow IDs are supplied. The profile binding checks
  require the node class and input to be reported by ComfyUI /object_info.
  Inspect each loader and verify exact checkpoint and reference files separately.
- `node ops/video-render-worker/studio/studio.mjs prepare brief.json draft.json profile.json shots.json`
  compiles deterministic per-shot private ComfyUI graphs with a cast reference,
  fixed voice direction, original spoken-line markup, and stable seeds and
  preparation keys. The original graph remains unchanged. Where the native
  profile exposes text and seed fields, it also emits the existing worker
  dispatchPayload shape. Otherwise it marks the binding incompatible and
  emits no worker payload; extend the existing worker binding contract before
  queueing. No prompt is submitted to ComfyUI; no database entries are written.

Optional env names: GEM_STUDIO_OLLAMA_URL (default http://127.0.0.1:11434),
GEM_STUDIO_COMFY_URL (default http://127.0.0.1:8188),
GEM_STUDIO_QWEN_MODEL (default qwen3:8b), GEM_STUDIO_PREP_ENABLED (default off).

## Owner's iPhone operations layer

- Yomo: manage containers, compose stacks and logs through the existing
  Docker/Portainer server. Use only the features included in the current plan.
- Pling: SSH and SFTP for diagnostics and recovery, not the permanent scheduler.
  Its screenshot and store listing show premium scheduling/agent functions;
  do not activate Pro. The existing server-side worker remains the scheduler.
- Tailscale: reconnect to the owner-approved studio host over a private network.
  Confirm the account plan permits the intended usage and apply restrictive
  access rules. Never expose Docker sockets, ComfyUI or Ollama publicly.
  Use ordinary authenticated SSH through the tailnet; prefer least privilege.
- Portainer Business: one optional view of the same Docker host; do not add
  a separate host or duplicate Yomo just for monitoring. Docker Engine on
  Linux is an alternative to Desktop for a dedicated host.

## Integration boundary and next production verification

The canonical trusted worker still owns durable leasing, journal recovery,
private storage, checksum verification, content-version finalization and approval.
No prepared shot may be published directly. A real integration must coordinate
per-shot render records, assembly and exact-version approval with that authority,
not create ungoverned social jobs. Existing Kokoro narration work PR #458 and
Buffer posting work PR #527 are separate; preserve their file ownership.
Use Qwen-Image for cast assets; Wan 2.2 for silent/product scenes; LTX-2.5 as a
later hardware-verified option; Kokoro for reusable reference voices or narration,
Whisper for caption timings, FFmpeg for final assembly. CapCut is optional
manual finishing rather than mandatory. Realistic voice identity and lip-sync
are not established by the textual voice direction in this pilot.

Before accepting production, benchmark two real connected episodes on the
authorized host with no unauthorized charges, validate identity/voice and
audio, caption accuracy, orientation and MP4, verify restart/idempotency,
observe actual GPU cost and confirm TikTok/TokMetric permitted delivery.
No actual GPU, Docker, Ollama or ComfyUI was reachable from the development
sandbox; FFmpeg and ffprobe were present. No actual inference was run.

## Tests

`node --test ops/video-render-worker/studio/studio.test.mjs` — 11 local
Node tests passed (mock service responses); CLI check truthfully reported
missing local engines; disabled-by-default CLI check also passed.
Repository checkout was unavailable due to certificate failure, so full
pnpm verification and exact-head CI are not claimed.

References:
- https://github.com/kandinskylab/kandinsky-6/tree/main/comfyui
- https://docs.comfy.org/development/comfyui-server/comms_routes
- https://ollama.com/blog/structured-outputs
- https://apps.apple.com/us/app/yomo-docker-portainer/id6479982236
- https://apps.apple.com/ca/app/pling-ssh-client-sftp/id6761271025
- https://tailscale.com/docs/features/tailscale-ssh
