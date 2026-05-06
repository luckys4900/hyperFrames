/**
 * ffprobe / ffmpeg ヘルパ（音声長・ストリーム情報・無音生成）
 */
import * as fs from "node:fs";
import {spawnSync} from "node:child_process";

export function assertFfmpegAvailable(): void {
	const r = spawnSync("ffmpeg", ["-version"], {
		encoding: "utf8",
		shell: process.platform === "win32",
		env: process.env,
	});
	if (r.error && (r.error as NodeJS.ErrnoException).code === "ENOENT") {
		throw new Error(
			"ffmpeg が見つかりません。https://ffmpeg.org/ をインストールし PATH を通してください。",
		);
	}
	if (r.status !== 0) {
		throw new Error("ffmpeg を実行できませんでした。");
	}
}

export function getAudioDurationSeconds(audioPath: string): number {
	if (!fs.existsSync(audioPath)) {
		throw new Error(`音声がありません: ${audioPath}`);
	}
	const r = spawnSync(
		"ffprobe",
		[
			"-v",
			"error",
			"-show_entries",
			"format=duration",
			"-of",
			"default=noprint_wrappers=1:nokey=1",
			audioPath,
		],
		{
			encoding: "utf8",
			shell: process.platform === "win32",
			env: process.env,
		},
	);
	if (r.status !== 0) {
		throw new Error(`ffprobe 失敗 (${audioPath}): ${r.stderr?.slice(0, 400) ?? ""}`);
	}
	const v = Number.parseFloat(r.stdout.trim());
	if (!Number.isFinite(v) || v <= 0) {
		throw new Error(`音声長を取得できません: ${audioPath}`);
	}
	return v;
}

export type AudioStreamInfo = {
	sampleRate: number;
	channels: number;
};

export function getAudioStreamInfo(audioPath: string): AudioStreamInfo {
	const r = spawnSync(
		"ffprobe",
		[
			"-v",
			"error",
			"-select_streams",
			"a:0",
			"-show_entries",
			"stream=sample_rate,channels",
			"-of",
			"csv=p=0",
			audioPath,
		],
		{
			encoding: "utf8",
			shell: process.platform === "win32",
			env: process.env,
		},
	);
	if (r.status !== 0 || !r.stdout?.trim()) {
		return {sampleRate: 24000, channels: 1};
	}
	const parts = r.stdout.trim().split(",");
	const sr = Number.parseInt(parts[0] ?? "24000", 10);
	const ch = Number.parseInt(parts[1] ?? "1", 10);
	return {
		sampleRate: Number.isFinite(sr) && sr > 0 ? sr : 24000,
		channels: Number.isFinite(ch) && ch > 0 ? ch : 1,
	};
}

/** anullsrc で無音 mp3 を生成 */
export function writeSilenceMp3(
	outPath: string,
	durationSec: number,
	info: AudioStreamInfo,
): void {
	const layout = info.channels >= 2 ? "stereo" : "mono";
	const lavfi = `anullsrc=sample_rate=${info.sampleRate}:channel_layout=${layout}`;
	const r = spawnSync(
		"ffmpeg",
		[
			"-y",
			"-f",
			"lavfi",
			"-i",
			lavfi,
			"-t",
			String(durationSec),
			"-acodec",
			"libmp3lame",
			"-q:a",
			"4",
			outPath,
		],
		{
			stdio: "inherit",
			shell: process.platform === "win32",
			env: process.env,
		},
	);
	if (r.status !== 0) {
		throw new Error(`無音 mp3 の生成に失敗: ${outPath}`);
	}
}
