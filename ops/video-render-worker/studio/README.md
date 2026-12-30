# GEM studio toolchain preparation (isolated, disabled by default)

This extends the existing trusted video worker; it does not replace it, duplicate the
database or add a publishing queue. It is local operator/agent tooling on Node 24.
No server changes, model downloads, purchases, GPU allocations or uploads are
triggered by this package. Keep it outside client-facing surfaces.


## Model license hold — commercial actor (2026-12-21)

**SoulX FlashHead Lite Q8 is a research-only technical benchmark, not GEM's commercial actor.** The GGUF model card lists Apache-2.0 but also identifies the embedded Lite LTX Video VAE. The audio.cpp maintainers' model-license inventory explicitly lists the bundled Lite LTX-0.9 VAE as research/academic only. The original Lightricks LTX Video 0.9 RAIL-M license restricts its permitted purpose accordingly. Do not rely on the top-level GGUF metadata to authorize paid client use, monetized production, redistribution, or public publishing. Keep any benchmark outputs owner-private and do not use them as a qualification receipt for a commercial worker.

Evidence:
- [Pinned GGUF model card](https://huggingface.co/audio-cpp/SoulX-FlashHead-GGUF/blob/cc83157045008de647a4ba11ca5ed19e66caa575/README.md)
- [Runtime model license inventory](https://github.com/0xShug0/audio.cpp/blob/main/docs/model_licenses.md) (soulx_flashhead row)
- [Original LTX Video 0.9 license](https://huggingface.co/Lightricks/LTX-Video/blob/032f1dd206063b920a0fccc2541ad0deb53edc4f/ltx-video-2b-v0.9.license.txt) (Permitted Purpose and admission of derivatives)

Evaluate [Ampixa TalkingHead](https://github.com/ampixa/talkinghead) / [weights and their notices](https://huggingface.co/ampixa/talkinghead) as a lower-compute portrait-only alternative; the published licensing covers Apache-2.0, MIT upstream components and MediaPipe, but verify the exact downloaded artifact manifest, transitive notices, quality, genuine face/voice consistency, and full-decode output before commercial clearance. The project's current docs expressly identify portrait limitations and some experimental renderer acceptance failures. This is a candidate, not a replacement for full-body cinematic action. The existing [InfiniteTalk](https://huggingface.co/MeiGen-AI/InfiniteTalk) graph path is a separate candidate: pin and verify the Wan base, auxiliary assets and graph on actual hardware before qualification. No new model is production approved by this note. Preserve the existing approval and worker boundaries; no automatic fallback may silently substitute research-only weights into a commercial job.

Kokoro's [upstream model](https://huggingface.co/hexgrad/Kokoro-82M) and [ONNX runtime](https://github.com/thewh1teagle/kokoro-onnx/blob/main/LICENSE), [Whisper tiny.en](https://huggingface.co/openai/whisper-tiny.en), and the [Stable Diffusion v1.5 reference model](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/tree/451f4fe16113bff5a5d2269ed5ad43b0592e9a14) have their own separate terms (Apache-2.0, MIT, and CreativeML OpenRAIL-M as applicable); image-use restrictions and the full dependency/license inventory still apply. No legal or creative clearance is claimed. Free Colab is a bounded interactive research benchmark, not an unattended or guaranteed production server; follow the [Colab limits](https://research.google.com/colaboratory/faq.html).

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

## Local editing and assembly pilot (no GPU required)

After an authorized render process has supplied two to twelve **actual** five-second
portrait MP4 shots, place them in a private directory. Audio is required on each
shot (silence is acceptable); unverified media is not a trusted worker receipt.
Create a render manifest in the same directory:

```json
{"schemaVersion":1,"preparedSha256":"<sha256 of the exact prepared shots.json bytes>","shots":[
  {"number":1,"idempotencyKey":"<shot 1 key from prepared shots.json>","file":"shot-1.mp4","sha256":"<sha256 of this rendered file>"},
  {"number":2,"idempotencyKey":"<shot 2 key from prepared shots.json>","file":"shot-2.mp4","sha256":"<sha256 of this rendered file>"}
]}
```

List every shot exactly once, in plan order. Run only on an approved machine with
FFmpeg and FFprobe (Node 24, no paid API calls):

```bash
GEM_STUDIO_PREP_ENABLED=true node ops/video-render-worker/studio/assemble.mjs shots.json render-manifest.json episode.mp4
```

The assembler checks the exact prepared document checksum, shot keys, shot file
hashes, size bounds, portrait dimensions and both audio/video track durations.
It re-encodes to portrait 720x1280 H.264/AAC at 30 fps and writes a private MP4 plus
an exact-hash JSON receipt, without overwriting an existing output. If a crash
leaves an MP4 without a receipt, treat it as incomplete and use a new private
destination. The manifest is operator-supplied, not signed renderer evidence;
the receipt does not authorize publication or bypass the canonical worker.
These files are local and must not be committed or uploaded. Production ingest,
caption timing, film quality, persistent orchestration and TokMetric delivery
still require their own verified integration.

Run `node --test ops/video-render-worker/studio/studio.test.mjs ops/video-render-worker/studio/assemble.test.mjs`.
The real encoding test uses synthetic colors and sine tones, not actor/model
outputs. The test is skipped if FFmpeg/FFprobe are unavailable; a skip is not a
media pass. This is a technical assembly proof only.

## Headless Linux engine — desktop not required

This is an additive Docker Engine + Compose v2 deployment profile for an
**existing approved Linux machine**, not a new cloud subscription. Docker
Desktop, remote desktop, and Codespaces are not needed. An authorized host must
remain powered on with adequate storage/RAM; GPU/model inference still needs
hardware verified for the actual model. A short CI run is not a permanent host.

From the repository root, on that host (Compose v2.24+):

```bash
docker compose -f ops/video-render-worker/studio/compose.yaml config --quiet
docker compose -f ops/video-render-worker/studio/compose.yaml up -d --build monitor
docker compose -f ops/video-render-worker/studio/compose.yaml exec monitor node monitor.mjs status
```

The default service runs only local read-only readiness probes every 60 seconds.
It uses a persistent heartbeat volume and restarts with the Docker daemon unless
manually stopped. A healthy heartbeat means the monitor is active, not that AI
inference, tenant isolation, production approval or publishing is ready. Yomo
and Pling/ShellFish can inspect container status over existing authorized host
access; no public service ports or Docker socket are exposed. Host networking
is deliberate on Linux so numeric loopback endpoints reach locally hosted
Ollama/ComfyUI. Bind those services to loopback and disable Ollama cloud mode;
don't expose them over the public network. Do not use the Linux host-network
assumptions on native macOS; a Linux VM or remote Linux host is required here.

### Private studio commands

Create a private directory **outside** the Git checkout with owner-only
permissions and an absolute path. Set GEM_STUDIO_PRIVATE_DIR to that path and
GEM_STUDIO_UID/GID to the directory owner's numeric IDs. Use the existing
`cli` profile for check, plan, prepare and assemble. For example:

```bash
docker compose -f ops/video-render-worker/studio/compose.yaml run --rm cli node studio.mjs check
```

All generation commands still require GEM_STUDIO_PREP_ENABLED=true.
No models are downloaded or installed automatically. Add separately verified
Ollama/ComfyUI with matching graph and original assets before inference.
Containers don't create compute capacity.

### Existing trusted worker as an optional service

The `trusted-worker` profile builds the canonical worker source and pinned
repository dependency lock. It does not add a new queue, storage authority or
publisher. It defaults off. Never operate both the existing systemd worker and
this container against the same journal/worker identity concurrently; migrate
a verified journal deliberately or retain the existing service. Before
activation, point GEM_STUDIO_WORKER_ENV_FILE to the existing owner-managed
private configuration **outside the repo**, with mode 0600. Never copy keys
into Compose, the Docker build context or Git. The build context has a strict
allowlist and runtime is unprivileged.

On an approved host, after confirming that the local engine, callback/storage
credentials and private bucket are authorized, run the canonical readiness check
only (no queue processing):
```bash
docker compose -f ops/video-render-worker/studio/compose.yaml run --rm --build trusted-worker --check
```
Starting the continuous worker requires explicit owner activation, setting
GEM_STUDIO_TRUSTED_WORKER_ENABLED=true and GEM_STUDIO_WORKER_RESTART_POLICY=unless-stopped,
and running the trusted-worker profile. Until then, leave it off. It uses an
independent persistent journal volume; do not delete that volume to reset failed
jobs. Container images need pinned, reviewed base image digests before production.

### Verification boundary

Local focused tests cover the monitor lifecycle, privacy, exact hash validation
and real FFmpeg synthetic assembly. Compose YAML policy and disabled entrypoint
were checked locally; this development sandbox has no Docker daemon. The separate
bounded GitHub-hosted Container Check workflow uses standard runners, no secrets,
no live provider credentials, no persistent runner and no real customer material.
Image build and container runtime verification are only established after their
exact-head workflow succeeds. No paid resources or live publication are activated.

## Qualification of the defined GEM agent standard

The private qualification runner connects the existing prepared shot graph to
an **already installed, owner-approved, isolated** ComfyUI instance. It
does not provision compute, install nodes, download models, use a hosted
inference API, write to TokMetric, or bypass the canonical trusted worker.
The prepared plan and all graph nodes, assets, model licenses, and installed
custom node code must be reviewed before execution. Network isolation is
an external host requirement: the attestation flag is not a firewall.
Do not use this runner on an instance processing production or other tenants'
jobs. Keep private plan and journal files outside the repository.

On that qualified Linux host, with the existing CLI image rebuilt, invoke:

```bash
# Use the exact reviewed plan hash, not an automatically generated approval.
docker compose -f ops/video-render-worker/studio/compose.yaml run --rm \
  -e GEM_STUDIO_QUALIFICATION_ENABLED=true \
  -e GEM_STUDIO_OFFLINE_HOST_ATTESTED=true \
  cli node qualify.mjs /private/prepared.json /private REVIEWED_SHA256
```

The same command resumes the same plan-specific journal. Each invocation
submits at most one new prompt per shot (up to 12 overall); it stops with
WAITING_FOR_LOCAL_RENDER when a render has no terminal result yet.
Use a bounded owner-authorized polling interval on the host; nothing is
scheduled automatically. Accepted prompt IDs survive process restart. A
submission intent without an acceptance, or an incomplete assembly, stops
for reconciliation instead of reposting blindly. Do not delete journal
files or create replacement workspaces to clear an uncertain submission.
Inspection of the local engine by client ID is required before a new pilot.
Network responses are bounded and redirects refused; only one MP4 in the
prompt's output history is accepted. Each clip is hash-bound, probed and
decoded. The final 1080x1920 H.264/AAC sample is private; scaling lower
resolution footage does not improve its native detail. A technical receipt
is not a creative approval, a trusted-worker receipt, or publication proof.

### Agent acceptance matrix — all rows required before production claims

| Capability | Required evidence | Present boundary |
| --- | --- | --- |
| Story intelligence | Local Qwen3 creates a coherent 30–60 s episode, retains series canon, cast, previous episode and hook across at least three consecutive episodes | Structured planning and durable three-episode draft continuity with fixture inference tested; live local inference not established |
| Character design | Original, licensed, consistent FLUX/Qwen-Image character references; exact cast identity across scenes and episodes | Reference inputs supported; real reference generation and visual consistency not established |
| Human acting | Kandinsky 6 Lite or approved equivalent runs an actual original dialogue graph with believable facial expressions, movement, coherent framing and lip sync; Wan action and later LTX variant tested independently | Graph qualification runner and private Wan/InfiniteTalk reference + audio conditioning path implemented; actual model inference, visual continuity, full license review and lip sync unverified |
| Voice and captions | Fixed Kokoro voice per character; accurate dialogue and Whisper word timestamps; understandable mix and readable timed captions | Private fixed-voice WAV preparation and word-timed caption/FFmpeg burn-in implemented; model calls tested with fixtures; private acting input preparation binds the exact padded voice file to the actor graph; real Kokoro/Whisper inference and dialogue-to-actor alignment still required |
| Final media | 6–12 planned five-second clips; genuine detail, 1080x1920 delivery, 30 fps, 30–60 s, H.264/AAC, complete decode and matching hashes | 1080p assembly and visible caption overlay with unchanged audio verified on synthetic media; no real episode or creative caption quality proof |
| Autonomous recovery | Durable episode and shot state, detected failures, safe resumes, no duplicate jobs, controlled resource limits, repeated successful runs on approved host | Private shot checkpoints and series process-crash recovery tested; production orchestration, host watchdog, and real-render endurance still need verification |
| Multi-account operations | Account/tenant-isolated assets, identity, consent, schedules and credentials; canonical TokMetric approval, AI label, upload/receipt and duplicate protection for each authorized account | No production mutation or publication in this feature; verify with authorized test accounts |
| Cost and independence | Actual installed local weights and verified throughput on approved existing hardware, no paid SaaS/API dependency or automatic spending; measured compute/storage usage | Local-only interface, no compute supplied by code; no guaranteed unlimited or zero-electricity operation |

Do not mark a model, tool, or row as completed from documentation, a
mock response, an upscale, a synthetic clip, a heartbeat or a merged PR.
Private test evidence must distinguish model-rendered scenes from synthetic
fixtures. Quality judging uses the actual episode with the owner-approved
rubric, and production activation requires the existing trusted worker,
account-specific permissions and explicit release gates.


## Private series continuity and restart recovery

The series planner wraps the existing local Ollama planner. It retains the
original workspace, premise, cast and model in a private, hash-linked SQLite
journal; the previous episode's draft carry-out becomes the next episode's
continuity. This is **draft memory**, not approved canon or an autonomous
publishing queue. It never substitutes a cloud API or publishes anything.

On the approved isolated host, run with Node 24+, a verified local Ollama
model, and an existing owner-only private directory (0700). The initial
brief is an owner-private 0600 file, episode 1, with 6–12 five-second shots.
Set GEM_STUDIO_PRIVATE_DIR to that existing absolute host directory and the
CLI UID/GID to its owner. With the rebuilt editor image:

```bash
docker compose -f ops/video-render-worker/studio/compose.yaml run --rm --build \
  -e GEM_STUDIO_PREP_ENABLED=true -e GEM_STUDIO_SERIES_ENABLED=true \
  -e GEM_STUDIO_OFFLINE_HOST_ATTESTED=true \
  cli node series.mjs /private/initial-brief.json /private 3
```

The target is an explicit cumulative episode count (1–10,000). A call adds
at most three drafts; retry the same target to continue safely, or increase
it to extend the series. A repeated completed target incurs no inference.
The SQLite transaction excludes competing planners and rolls back interrupted
inference, while committed drafts survive process termination. A failed or
interrupted pure model request may be retried; this is not a guarantee of
exactly-once inference. Each successful episode exports immutable
`brief.json`, `draft.json` and `series-receipt.json` under
`<private>/<workspace>/<series>/episode-00001/` etc., compatible with the
existing shot preparation interface. Missing exports recover from the
journal; conflicting files, altered cast/premise or corrupted memory fail
closed. Never share the private directory or reset it to resolve a conflict.

This builds no new scheduler, render authority or publisher. A later
approved host orchestrator may issue bounded invocations; the canonical
trusted worker and TokMetric review/publish controls remain authoritative.
Tests use fixture model responses (including an actual killed planner
process) and do not establish real Qwen3, character identity, acting or
publishing quality.


## Offline character dialogue and word-timed captions

These two private tools reuse the existing Studio brief, draft and qualified
assembly receipts. They do not start a render, replace an actor's recorded
audio, publish content, or invoke a hosted speech service. The editor image
includes their sources and FFmpeg's DejaVu caption font. The actual Python
model environments remain **on the isolated Linux host**; the editor image
does not install PyTorch, Kokoro or Whisper or fetch model weights.

### 1. Prepare fixed Kokoro voices

The host must already have an approved Python virtual environment containing
Kokoro, its English grapheme-to-phoneme dependencies, NumPy and CPU PyTorch,
as well as reviewed local model, configuration and voice packs. Verify
licenses and provenance before approving their SHA-256 digests. Use locally
created fictional character voice assignments, not unauthorized voice clones.
The reviewed owner-private profile (mode 0600) has this structure; all paths
and digests are real local values, not aliases or automatic downloads:

```json
{
  "schemaVersion": 1,
  "workspace": "gem",
  "series": "original",
  "engine": "kokoro-82m-v1",
  "model": {"path": "/approved/kokoro-v1_0.pth", "sha256": "REVIEWED_MODEL_SHA256"},
  "config": {"path": "/approved/config.json", "sha256": "REVIEWED_CONFIG_SHA256"},
  "voices": [
    {"actor": "Mira", "voiceLabel": "Fixed voice one", "langCode": "a",
     "pack": {"path": "/approved/mira.pt", "sha256": "REVIEWED_VOICE_SHA256"}},
    {"actor": "Eli", "voiceLabel": "Fixed voice two", "langCode": "b",
     "pack": {"path": "/approved/eli.pt", "sha256": "REVIEWED_VOICE_SHA256"}}
  ]
}
```

Optional ONNX backend (same Kokoro model family): use `schemaVersion: 2`,
`engine: "kokoro-82m-onnx-v1"`, a local `.onnx` model asset, and a
`voiceBundle` asset (`.bin`) instead of `config`. Each voice object retains
`actor`, `voiceLabel`, and `langCode`, and uses a distinct `voiceId`
(e.g. `af_heart`/US or `bm_george`/UK) instead of `pack`.
Both assets require exact reviewed SHA-256 hashes. Install reviewed
`kokoro-onnx`, NumPy and its ONNX Runtime/phonemizer dependencies in the
isolated local environment before use. The subprocess uses the local model
and voice bundle, and the per-voice receipt identifies the bundle and voice
ID together. Previously bound series cannot silently switch backend.
The optional backend does not change the voice preparation CLI or acting
receipt shape. Upstream: https://github.com/thewh1teagle/kokoro-onnx .
A bounded interactive qualification on 2026-12-20 successfully executed
Kokoro ONNX 0.6.1 with the public model-files-v1.1 assets and a 2.548-second
fictional line, plus Transformers Whisper tiny.en with nine word timestamps.
The exact Python adapter source (SHA-256
`3f649bd298c0faf73ddeb20dbc15c91ec4367df9b2b90ad49ff4b4627fd0ef16`)
was then executed under the offline-mode environment with two distinct
voices (`af_heart` 2.548 s and `bm_george` 3.03 s), both 24 kHz mono
PCM16 mode 0600; their output hashes differed for the same dialogue.
This verifies the Python adapter itself, not the entire native host,
production queue or acting graph. The notebook used a temporary free T4;
it is not persistent compute, a verified acting render, or permission
to publish. The native PyTorch installation failed in that notebook.

Voice labels and cast IDs must match the actual brief exactly. The initial
series binding is immutable; each character has a distinct approved local
voice pack or a distinct ID in the pinned voice bundle, and every episode
reuses the same approved voice identity and model. Only
US and UK English language codes are enabled initially. With Node 24 and
the trusted local environment, execute on the host:

```bash
GEM_STUDIO_PREP_ENABLED=true GEM_STUDIO_VOICE_ENABLED=true \
GEM_STUDIO_OFFLINE_HOST_ATTESTED=true \
node ops/video-render-worker/studio/voice.mjs \
  /private/gem/original/episode-00001/brief.json \
  /private/gem/original/episode-00001/draft.json \
  /private/voice-profile.json REVIEWED_PROFILE_SHA256 /private /opt/gem-voice/bin/python
```

Each non-silent shot gets a hash-bound 24 kHz mono PCM WAV at most five
seconds long, with no text truncation or artificial acceleration. The
`voice-lines/voice-receipt.json` binds the exact brief, draft, fixed series
profile and each line to its audio. The actual graph must subsequently
accept those WAV inputs and prove lip-sync on the approved render host;
do not attach them as an unrelated post-hoc dub or claim acting is complete.

### 2. Transcribe and burn captions into the verified private assembly

Use an installed OpenAI Whisper Python environment and a reviewed local
`.pt` file (absolute non-symlink path and exact SHA-256), not a model alias.
Whisper runs CPU inference on the extracted original mono audio, requesting
word-level timestamps in JSON. Set the language to that of the actual audio
(e.g. `en`). No scripted timestamps are invented; missing, overlapping,
zero-length, unsafe or out-of-range word timings fail closed rather than
generating false captions. FFmpeg renders large timed words within a fixed
vertical-video safe area and copies the source AAC track without changing it.

```bash
GEM_STUDIO_PREP_ENABLED=true GEM_STUDIO_CAPTION_ENABLED=true \
GEM_STUDIO_OFFLINE_HOST_ATTESTED=true \
node ops/video-render-worker/studio/caption.mjs \
  /private/qualification-PLAN_HASH/episode.mp4 /private \
  /opt/gem-whisper/bin/python /approved/whisper-model.pt REVIEWED_MODEL_SHA256 en
```

The adjacent existing assembly receipt must match the exact source video.
The private output includes `captioned.mp4`, `words.json` and a hash-bound
`caption-receipt.json`. Completed runs are idempotent; conflicts or
interrupted output reservations hold rather than overwriting private assets.
A real model transcription is still subject to creative review for
accuracy, spelling, readability and timing. Offline flags prevent
supported model-library downloads but are **not a firewall**: host network
isolation and reviewed local dependencies remain mandatory.

Focused tests use explicitly synthetic WAV/Whisper fixtures, verify actual
FFmpeg caption pixels and unchanged AAC packet hashes, and test fixed voice
binding, asset tampering, conflict detection and exact replay. They are not
evidence of real Kokoro speech or Whisper recognition quality. Voice and
caption receipts are private technical evidence, not TokMetric approval or
production publication authority.


## Private reference-and-voice-conditioned acting qualification

The existing Kandinsky profile remains available for private experiments.
Do not assume the native Kandinsky 6 audio-to-video mode can simultaneously
use a character reference image: the upstream generation-mode documentation
explicitly excludes combining audio and image. Also review each component's
license before monetizing output: the T8 Kandinsky wrapper notes a
noncommercial license on one shared audio decoder. The MIT license on the
DiT or code alone does not establish rights to a full commercial pipeline.

- [Kandinsky native generation modes](https://github.com/kandinskylab/kandinsky-6/blob/main/docs/generation_modes.md)
- [Kandinsky T8 component licensing](https://github.com/T8mars/Comfyui-Kandinsky-T8#credits-and-licenses)
- [InfiniteTalk weights card](https://huggingface.co/MeiGen-AI/InfiniteTalk)
- [WanVideoWrapper example workflow](https://github.com/kijai/ComfyUI-WanVideoWrapper/blob/main/example_workflows/wanvideo_2_1_14B_I2V_InfiniteTalk_example_03.json)
- [WanVideoWrapper audio conditioning nodes](https://github.com/kijai/ComfyUI-WanVideoWrapper/blob/main/multitalk/nodes.py)

For the fixed-voice and fixed-reference dialogue experiment, the opt-in
`acting.mjs` compiler integrates an already installed, reviewed local
WanVideoWrapper/InfiniteTalk graph, not an external API or another queue.
InfiniteTalk's published model card describes image-plus-audio driving of
head, face, and body motion; that capability must be demonstrated on GEM's
original approved assets. The Apache-2.0 card for that model is not a
blanket license for the WAN base model, encoders, add-on nodes, voice
packs, reference assets or all quantized distributions. Review each local
component and record the evidence before approving its exact digest.

The reviewed profile is an owner-private JSON file, with these exact
top-level fields:

- `schemaVersion: 1`, `workspace`, `series`, `engine: "wan-infinitetalk"`.
- `voiceProfileSha256`: the exact previously bound Kokoro profile digest.
- `licenseEvidenceSha256`: hash of the owner-reviewed local component
  inventory and license/provenance evidence document. The compiler checks
  the digest, not legal clearance; fixture docs do not authorize use.
- `references`: one object per original cast member, each containing the
  exact brief `actor`, `filename` and approved reference image `sha256`.
- `spoken`: a real installed API-format workflow with `workflow`,
  `image`, `audio`, `video`, `seed`, `outputNodeId`,
  `voiceConditionerId`, `imageConditionerId`. Each input binding has
  `nodeId` and `input`. Use local LoadImage/image, LoadAudio/audio,
  the actual text and numeric seed inputs, MultiTalkWav2VecEmbeds and
  WanVideoImageToVideoMultiTalk; their outputs must reach the video
  path, with InfiniteTalk weights selected. VHS_VideoCombine must mux
  the supplied audio. The initial profile uses 25 fps, 125 frames,
  explicit portrait geometry and one visible actor/voice per shot.
- `silent`: a reviewed silent Wan action graph with the same four input
  bindings and output node, but no voice conditioning; only its audio
  mux receives the staged digital silence. Use null only when there
  are no silent shots in the episode.

Use actual API-format graph export and installed `/object_info` (UI
canvas JSON is not an API graph). No invented complete workflow or
unreviewed custom-node installation is shipped. Approve the exact profile
only after reviewing graph paths, checkpoint selection, licensed assets
and device capacity.

On the isolated native Linux host, the ComfyUI input directory must be
owner-private (0700), on the same host, accessible to the actual
ComfyUI process, and not shared with other tenants. Run:

```bash
GEM_STUDIO_PREP_ENABLED=true GEM_STUDIO_ACTING_PREP_ENABLED=true \
GEM_STUDIO_OFFLINE_HOST_ATTESTED=true \
node ops/video-render-worker/studio/acting.mjs \
  /private/gem/original/episode-00001/brief.json \
  /private/gem/original/episode-00001/draft.json \
  /private/gem/original/episode-00001/voice-lines/voice-receipt.json \
  /private/acting-profile.json /private/component-license-review.json \
  /private/gem/original/references /opt/ComfyUI/input \
  /private /private/prepared-acting.json REVIEWED_ACTING_PROFILE_SHA256
```

The compiler verifies original reference hashes, exact brief/draft and
voice receipts, checks actual local node schemas and graph ancestry,
pads voiced PCM to five seconds **without modifying the spoken samples**,
stages immutable tenant-scoped inputs and prepares the existing private
qualification contract. Silent action uses a separate reviewed graph and
five seconds of silence, not an unrelated fake dialogue. Each shot binds
asset digests into its idempotency key. No prompt is submitted by this
step. This profile deliberately does **not** claim compatibility with
the canonical trusted production worker.

For actual inference, review the produced plan and use the existing
qualification runner with its exact approved SHA. On the native host:

```bash
GEM_STUDIO_COMFY_INPUT_DIR=/opt/ComfyUI/input \
GEM_STUDIO_QUALIFICATION_ENABLED=true GEM_STUDIO_OFFLINE_HOST_ATTESTED=true \
node ops/video-render-worker/studio/qualify.mjs \
  /private/prepared-acting.json /private REVIEWED_PREPARED_SHA256
```

The runner rechecks staged owner-private bytes before submission and
completion. Any changed or missing asset holds the private render.
Technical tests use real synthetic image/PCM files and fixture node
schemas, not a real GPU/ComfyUI installation. Do not treat a compiled
payload, an accepted prompt, or a synthetic test as realistic human
acting or publication approval.

## SoulX spoken-shot qualification backend (optional, private)

A second **spoken portrait** backend is available for the existing acting
preparer and qualification journal. This is not a full-body cinematic model
or a substitute for the existing silent-action ComfyUI path. A mixed or silent
episode fails closed for this backend; no still image is passed off as action.
The runtime is local, disabled by default, and never calls TokMetric.

On a qualified GEM-owned Linux CUDA machine, install a reviewed official
audio.cpp release and its required CUDA libraries in the standard loader
paths. Keep the executable and exact SoulX-FlashHead-Lite-Q8_0.gguf file at
canonical absolute, non-symlink paths. The pinned GGUF SHA-256 is
`29f186f666a4b1ee8af257a2163d521545d94c600c46d97998c57d6fefc95751`.
Record the installed executable SHA-256 separately from its release archive.
Review the upstream code, model, VAE/component licenses and intended commercial
use before approving the profile. Evidence digests do not constitute legal
clearance. Do not use a notebook as a permanent remote worker.

Use the existing acting.mjs arguments and approved voice receipt. For this
profile use the existing workspace, series, voiceProfileSha256,
licenseEvidenceSha256 and complete pinned references, then set:

```json
{
  "schemaVersion": 1,
  "engine": "soulx-flashhead-lite-q8",
  "runtime": {
    "binary": {"path": "/opt/gem/audiocpp_server", "sha256": "REVIEWED_BINARY_SHA256"},
    "model": {"path": "/opt/gem/SoulX-FlashHead-Lite-Q8_0.gguf", "sha256": "29f186f666a4b1ee8af257a2163d521545d94c600c46d97998c57d6fefc95751"}
  }
}
```

Merge those fields into the complete reviewed profile, removing the ComfyUI
spoken/silent graph fields. The existing input-directory argument becomes a
private asset staging directory. Prepare and approve its exact plan digest.
Use the existing `qualify.mjs` CLI on the host (not a default container without
CUDA access) with `GEM_STUDIO_SOULX_PYTHON=/usr/bin/python3`,
`GEM_STUDIO_COMFY_INPUT_DIR` pointing to that staged directory, and both
qualification/offline-host flags explicitly enabled. Asset and model hashes,
bounded 512x512 RGB24 SSE chunks, frame count and motion, full MP4 decode,
five-second shot duration, durable intent/receipt and canonical assembly
are checked. Speech is preserved and the five-second slot uses zero padding;
the visible crop is scaled, not native 720p or 1080p actor inference.
Model/runtime installation and network isolation remain host requirements.
Do not enable the trusted worker or publishing from this sample receipt.

Notebook qualification separately proved real 512x512 speech-conditioned
portrait output on a free T4, including two fixed voices and a returning
character. The repository adapter's exact five-second padded inference
path has not yet been exercised on its target GEM-owned host. Mock renderer
and protocol tests are software checks, not additional GPU proof.

### Real connected dialogue evidence (2026-12-20)

- Original fictional two-person story, "The Letter": opening female line,
  male response, return to the exact first reference with a different line.
- Real SoulX Lite Q8: three 72-frame 512x512 RGB renders at 25 fps.
  The returning character reference SHA-256 was
  `07bf1e14b36651a6e33368c029da5b7e8388e2863f8233062f769815923707d6`;
  the second character was
  `5fbcf9d9049b665c7cd10285ccecf7dc40451bfbd94328c3123d8ef74cd57925`.
- Kokoro fixed female/male voice IDs af_heart/bm_george, exact generated
  WAVs fed to the real actor. The second/third renders took 40.45/37.28
  seconds on the temporary T4; no paid resources were added.
- Whisper word timing, with one explicitly corrected ASR plural error in
  the male line (dads -> scripted Dad), then FFmpeg 720x1280 H.264/AAC
  7.552-second review scene, 187 final video frames, 2,067,380 bytes,
  SHA-256 `7e0c3e313c80d26a3948b900cbf1734c86d68a8749b23c7474618dcccf4765f5`.
  Full video/audio decode passed. The visual contact sheet confirms
  repeat appearance; the male performance is restrained and his eyes are
  often closed. Portrait-based shot/reverse-shot only, not a full movie.
- No permanent GPU, commercial clearance, production worker receipt, silent
  action, two full episodes, TikTok account upload or public posting was
  established by this test.

## Native host capacity screen — before provisioning or inference

Run this **read-only** check on the already authorized Linux machine, using
an existing absolute owner-private directory outside the repository:

```bash
node ops/video-render-worker/studio/host-check.mjs spoken-pilot /absolute/private-directory
node ops/video-render-worker/studio/host-check.mjs studio-24gb /absolute/private-directory
```

The starter profile is a conservative capacity screen for the T4 portrait
pilot, not a benchmark promise. The second profile screens one 24 GB-class
GPU for the next qualification stage (at least 22 GiB total and 20 GiB
currently free on the same GPU). It also checks Linux/Node 24, host-visible
available RAM, FFmpeg/FFprobe, Python 3, owner-only directory ownership and
available disk. The 50/150 GiB disk and 8/24 GiB RAM thresholds are provisional
engineering headroom, not upstream model requirements. It never sums VRAM
across devices, never creates directories, installs software, downloads
weights or starts inference. Exit 2 means capacity is not verified; exit 0
means **candidate only**, not production ready. The report omits device IDs
and private paths. Host-visible memory may overstate limits in containers;
verify effective cgroup limits and isolation separately.

Before any GPU provider deployment, independently verify the account is
credit-only, no card or auto-recharge is required, and a provider-enforced
cutoff prevents new spending. This script cannot read a provider account or
enforce billing. An expiring grant or notebook is **not permanent compute**.
Keep existing trusted-worker and publishing switches disabled until the
canonical readiness, real end-to-end model/episode and private approved
TokMetric delivery gates are satisfied. Model/runtime/license checks remain
separate from hardware capacity.

The exact Python adapter source from commit
`1844dc5bd2f95406f9385b19fa5d31a5e9d67f29` was subsequently run on the
temporary T4 with the canonical pinned GGUF file: 144 generated native
512x512 frames, exact five-second 720x1280 H.264/AAC output, 125 final frames
at 25 fps, full decode passed, 68.47 seconds including verification and mux.
This is a real adapter-level result, **not** a completed production host or
full episode. See the linked PR #563 evidence for the exact output digest.
