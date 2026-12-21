"""Bounded, offline, single-shot SoulX qualification on an approved CUDA host.
No download, public listener, account credential, production worker or publishing.
"""
import base64
import hashlib
import http.client
import json
import os
import signal
import socket
import stat
import subprocess
import sys
import time
import wave
from pathlib import Path

MODEL_SHA = "29f186f666a4b1ee8af257a2163d521545d94c600c46d97998c57d6fefc95751"
WIDTH = HEIGHT = 512
FPS = 25
MAX_FRAMES = 168
MAX_LINE = 28 * 1024 * 1024


def require(ok, code):
    if not ok:
        raise RuntimeError(code)


def verified(asset, limit):
    path = Path(asset["path"])
    require(path.is_absolute() and path.resolve(strict=True) == path, "NON_CANONICAL_ASSET")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as f:
        a = os.fstat(f.fileno())
        require(stat.S_ISREG(a.st_mode) and 0 < a.st_size <= limit and not a.st_mode & 0o022, "UNSAFE_ASSET")
        sha = hashlib.sha256()
        remaining = a.st_size
        while remaining:
            chunk = f.read(min(1024 * 1024, remaining))
            require(bool(chunk), "ASSET_CHANGED")
            sha.update(chunk)
            remaining -= len(chunk)
        b = os.fstat(f.fileno())
        require(a.st_size == b.st_size and a.st_mtime_ns == b.st_mtime_ns and sha.hexdigest() == asset["sha256"], "ASSET_DIGEST_MISMATCH")
    return path


def ffmpeg(args, timeout=120):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-n", *args], check=True,
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=timeout)


def reserve_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def stream_frames(port, request, raw, deadline):
    """Validated SSE, bounded chunk count, frame shape, format, and motion."""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=180)
    count = chunks = 0
    done = motion = False
    last = None
    try:
        conn.request("POST", "/v1/tasks/stream", json.dumps(request), {"Content-Type": "application/json"})
        with conn.getresponse() as response, raw.open("xb") as out:
            require(response.status == 200, "ACTOR_HTTP_FAILED")
            while True:
                require(time.monotonic() < deadline, "ACTOR_DEADLINE")
                line = response.readline(MAX_LINE + 1)
                require(len(line) <= MAX_LINE, "ACTOR_FRAME_LINE_TOO_LARGE")
                if not line:
                    break
                if not line.startswith(b"data: "):
                    continue
                data = line[6:].strip()
                if data == b"[DONE]":
                    break
                event = json.loads(data)
                require(event.get("type") != "error", "ACTOR_STREAM_ERROR")
                if event.get("type") == "task.stream.done":
                    done = True
                    continue
                for art in event.get("event", {}).get("artifacts", []):
                    meta = art.get("meta", {})
                    if not all(k in meta for k in ("width", "height", "frames", "fps", "chunk_index")):
                        continue
                    n = int(meta["frames"])
                    require(not done and int(meta["width"]) == WIDTH and int(meta["height"]) == HEIGHT
                            and float(meta["fps"]) == FPS and meta.get("format") == "rgb24"
                            and int(meta["chunk_index"]) == chunks and 0 < n <= 24
                            and count + n <= MAX_FRAMES, "INVALID_ACTOR_FRAME_METADATA")
                    pix = base64.b64decode(art["payload"], validate=True)
                    stride = WIDTH * HEIGHT * 3
                    require(len(pix) == n * stride, "INVALID_ACTOR_FRAME_BYTES")
                    for i in range(n):
                        # Compare complete frames: 1536 is one 512px RGB row,
                        # so the old stride sampled only the leftmost column.
                        # A stationary background can hide genuine face motion
                        # there. This is a byte-variation check, not lip-sync QC.
                        sample = hashlib.sha256(memoryview(pix)[i * stride:(i + 1) * stride]).digest()
                        if last is not None and sample != last:
                            motion = True
                        last = sample
                    out.write(pix)
                    count += n
                    chunks += 1
        require(done and count >= 125 and motion, "INSUFFICIENT_ACTOR_MOTION")
    finally:
        conn.close()
    return count


def stop_process(proc):
    if proc.poll() is None:
        os.killpg(proc.pid, signal.SIGTERM)
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGKILL)
            proc.wait(timeout=10)


def main():
    require(len(sys.argv) == 2 and os.environ.get("HF_HUB_OFFLINE") == "1", "OFFLINE_ONLY")
    work = Path.cwd()
    job = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    binary = verified(job["runtime"]["binary"], 512 * 1024 * 1024)
    require(job["runtime"]["model"]["sha256"] == MODEL_SHA, "MODEL_NOT_PINNED")
    model = verified(job["runtime"]["model"], 16 * 1024**3)
    image, voice = verified(job["reference"], 16 * 1024**2), verified(job["audio"], 250000)
    with wave.open(str(voice), "rb") as f:
        require((f.getnchannels(), f.getsampwidth(), f.getframerate()) == (1, 2, 24000)
                and 2400 <= f.getnframes() <= 120000, "VOICE_WAV_INVALID")
    speech = work / "speech16k.wav"
    ffmpeg(["-i", str(voice), "-af", "apad", "-t", "5", "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", str(speech)])
    port = reserve_port()
    config = {"host": "127.0.0.1", "port": port, "backend": "cuda", "device": 0, "threads": 2,
              "lazy_load": True, "max_loaded_models": 1,
              "models": [{"id": "flashhead", "family": "soulx_flashhead", "path": str(model), "task": "gen", "mode": "streaming"}]}
    cfg = work / "config.json"
    with cfg.open("x") as f:
        json.dump(config, f)
    raw = work / "actor.rgb"
    # Dependencies must be installed in the approved host's standard library paths.
    # No inherited app secrets or arbitrary environment loader paths.
    with (work / "actor.log").open("xb") as log:
        proc = subprocess.Popen([str(binary), "--config", str(cfg), "--no-ui", "--log"], cwd=work,
                                stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True)
        try:
            for _ in range(40):
                require(proc.poll() is None, "ACTOR_PROCESS_EXITED")
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=2)
                try:
                    conn.request("GET", "/health")
                    if conn.getresponse().status == 200:
                        break
                except OSError:
                    pass
                finally:
                    conn.close()
                time.sleep(.5)
            else:
                raise RuntimeError("ACTOR_HEALTH_TIMEOUT")
            request = {"model": "flashhead", "stream_format": "sse", "include_artifacts": True,
                       "request": {"audio": str(speech), "options": {"reference_image_file": str(image),
                                   "width": WIDTH, "height": HEIGHT, "num_inference_steps": 4, "seed": job["seed"]}}}
            frames = stream_frames(port, request, raw, time.monotonic() + 300)
        finally:
            stop_process(proc)
    # Recheck exact approved inputs before publishing even a private clip.
    for asset, limit in ((job["runtime"]["binary"], 512 * 1024**2), (job["runtime"]["model"], 16 * 1024**3),
                         (job["reference"], 16 * 1024**2), (job["audio"], 250000)):
        verified(asset, limit)
    output = work / "actor.mp4"
    ffmpeg(["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "512x512", "-r", "25", "-i", str(raw),
            "-i", str(voice), "-vf", "crop=288:512:112:0,scale=720:1280:flags=lanczos", "-af", "apad",
            "-t", "5", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
            "-movflags", "+faststart", str(output)])
    print(json.dumps({"frames": frames, "nativeWidth": WIDTH, "nativeHeight": HEIGHT, "fps": FPS}))


if __name__ == "__main__":
    # Ensure an ordinary parent timeout runs the child cleanup.
    def terminate(_sig, _frame):
        raise SystemExit(1)
    signal.signal(signal.SIGTERM, terminate)
    os.umask(0o077)
    try:
        main()
    except Exception:
        print("SOULX_LOCAL_INFERENCE_FAILED", file=sys.stderr)
        sys.exit(1)
