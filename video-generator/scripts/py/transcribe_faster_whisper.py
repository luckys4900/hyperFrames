"""
faster-whisper で音声を転写し JSON を出力する（Node から spawn 用）
Usage: python transcribe_faster_whisper.py <audio_path> <out_json_path>
環境変数: FW_MODEL (default: small), FW_DEVICE (default: cpu), FW_COMPUTE_TYPE (default: int8)
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def main() -> None:
	if len(sys.argv) < 3:
		print("Usage: python transcribe_faster_whisper.py <audio_path> <out_json_path>", file=sys.stderr)
		sys.exit(2)

	audio_path = Path(sys.argv[1])
	out_path = Path(sys.argv[2])

	if not audio_path.is_file():
		print(f"Audio not found: {audio_path}", file=sys.stderr)
		sys.exit(1)

	model_size = os.environ.get("FW_MODEL", "small")
	device = os.environ.get("FW_DEVICE", "cpu")
	compute_type = os.environ.get("FW_COMPUTE_TYPE", "int8")

	from faster_whisper import WhisperModel

	model = WhisperModel(model_size, device=device, compute_type=compute_type)
	segments_iter, info = model.transcribe(
		str(audio_path),
		beam_size=5,
		language="ja",
		vad_filter=True,
	)

	segments: list[dict[str, float | str]] = []
	for seg in segments_iter:
		segments.append(
			{
				"start": float(seg.start),
				"end": float(seg.end),
				"text": seg.text.strip(),
			}
		)

	out_path.parent.mkdir(parents=True, exist_ok=True)
	payload = {
		"language": info.language,
		"duration": info.duration,
		"segments": segments,
	}
	out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
	print(f"Wrote {out_path}", file=sys.stderr)


if __name__ == "__main__":
	main()
