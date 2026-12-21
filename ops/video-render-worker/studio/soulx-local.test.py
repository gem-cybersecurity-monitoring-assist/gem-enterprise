"""Synthetic protocol fixtures only; no GPU, service, or network is contacted."""
import base64
import importlib.util
import io
import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("soulx_local", Path(__file__).with_name("soulx-local.py"))
actor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(actor)


def sample(chunks=6, bad_index=False, done=True, frozen=False, bad_data=False, interior_only=False):
    lines = []
    for i in range(chunks):
        n = 24
        # 2x2 mock frames to exercise parser without allocating model-sized fixtures.
        pixels = b"".join((b"\x00" * 3 + bytes([k % 256]) * 3 + b"\x00" * 6)
                          if interior_only else bytes([0 if frozen else k % 256]) * 12 for k in range(n))
        if bad_data:
            pixels = pixels[:-1]
        event = {"event": {"artifacts": [{"payload": base64.b64encode(pixels).decode(),
                 "meta": {"width": "2", "height": "2", "fps": "25", "frames": str(n),
                          "chunk_index": str(i + int(bad_index)), "format": "rgb24"}}]}}
        lines.append(b"data: " + json.dumps(event).encode() + b"\n")
    if done:
        lines.append(b'data: {"type":"task.stream.done"}\n')
    return b"".join(lines) + b"data: [DONE]\n"


class Response(io.BytesIO):
    status = 200


class Protocol(unittest.TestCase):
    def run_stream(self, data):
        with tempfile.TemporaryDirectory() as folder, patch.object(actor, "WIDTH", 2), patch.object(actor, "HEIGHT", 2), patch.object(actor.http.client, "HTTPConnection") as connection:
            connection.return_value.getresponse.return_value = Response(data)
            raw = Path(folder) / "actor.rgb"
            result = actor.stream_frames(12345, {"mock": True}, raw, time.monotonic() + 5)
            self.assertEqual(raw.stat().st_size, 144 * 12)
            connection.assert_called_once_with("127.0.0.1", 12345, timeout=180)
            return result

    def test_valid_stream(self):
        self.assertEqual(self.run_stream(sample()), 144)

    def test_motion_with_fixed_left_edge(self):
        self.assertEqual(self.run_stream(sample(interior_only=True)), 144)

    def test_rejects_invalid_or_incomplete_stream(self):
        for kw in ({"bad_index": True}, {"done": False}, {"frozen": True}, {"bad_data": True}, {"chunks": 8}, {"chunks": 5}):
            with self.subTest(kw=kw), self.assertRaises(RuntimeError):
                self.run_stream(sample(**kw))


if __name__ == "__main__":
    unittest.main()
