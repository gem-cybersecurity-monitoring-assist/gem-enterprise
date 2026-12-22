"""Local-only Kokoro adapter. Invoked with a validated private job by voice.mjs."""
import json
import os
import sys
import wave
from pathlib import Path


def write_pcm(samples, number):
    import numpy as np

    audio = np.asarray(samples)
    if audio.ndim != 1 or not np.isfinite(audio).all():
        raise RuntimeError("invalid audio")
    if not 2400 <= len(audio) <= 120000:
        raise RuntimeError("voice does not fit shot")
    if float(np.max(np.abs(audio))) < 0.001:
        raise RuntimeError("silent voice line")
    pcm = np.round(np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
    dest = Path.cwd() / ("shot-%d.wav" % number)
    with open(dest, "xb") as handle:
        os.fchmod(handle.fileno(), 0o600)
        with wave.open(handle, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(24000)
            wav.writeframes(pcm.tobytes())
        handle.flush()
        os.fsync(handle.fileno())


def synthesize_onnx(job):
    # Local, preinstalled ONNX implementation: no model download, token, or API.
    from kokoro_onnx import Kokoro

    model = Kokoro(job["model"], job["voiceBundle"])
    available = set(model.get_voices())
    for shot in job["shots"]:
        voice = shot["voiceId"]
        if voice not in available:
            raise RuntimeError("unavailable voice")
        language = {"a": "en-us", "b": "en-gb"}[shot["langCode"]]
        samples, rate = model.create(shot["dialogue"], voice=voice, speed=1.0, lang=language)
        if rate != 24000:
            raise RuntimeError("invalid sample rate")
        write_pcm(samples, shot["number"])


def main():
    if len(sys.argv) != 2 or os.environ.get("HF_HUB_OFFLINE") != "1":
        raise RuntimeError("offline adapter only")
    with open(sys.argv[1], encoding="utf-8") as f:
        job = json.load(f)
    if job.get("engine") == "kokoro-82m-onnx-v1":
        synthesize_onnx(job)
        return
    # These dependencies and files must already be present on the isolated
    # worker. The caller verifies exact approved hashes before and after.
    import numpy as np
    import torch
    from kokoro import KModel, KPipeline

    torch.set_num_threads(2)
    repo = "hexgrad/Kokoro-82M"
    model = KModel(repo_id=repo, config=job["config"], model=job["model"]).to("cpu").eval()
    pipelines, packs = {}, {}
    for shot in job["shots"]:
        lang, voice = shot["langCode"], shot["packPath"]
        if lang not in pipelines:
            pipelines[lang] = KPipeline(lang_code=lang, repo_id=repo, model=model, trf=False, device="cpu")
        if voice not in packs:
            packs[voice] = torch.load(voice, map_location="cpu", weights_only=True)
        samples, count = [], 0
        with torch.inference_mode():
            for result in pipelines[lang](shot["dialogue"], voice=packs[voice], speed=1.0):
                if result.audio is None:
                    raise RuntimeError("missing audio")
                audio = result.audio.detach().cpu().numpy()
                if audio.ndim != 1 or not np.isfinite(audio).all():
                    raise RuntimeError("invalid audio")
                count += len(audio)
                if count > 120000:  # five seconds at 24 kHz
                    raise RuntimeError("dialogue exceeds shot")
                samples.append(audio)
        if not samples or count < 2400:
            raise RuntimeError("short voice line")
        write_pcm(np.concatenate(samples), shot["number"])


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Avoid echoing private dialogue or model filesystem paths.
        print("KOKORO_LOCAL_SYNTHESIS_FAILED", file=sys.stderr)
        sys.exit(1)
