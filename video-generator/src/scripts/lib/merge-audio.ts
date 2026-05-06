/**
 * 複数 mp3 を acrossfade（シーン間）＋全体 afade（頭尾）で 1 本に結合
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

import {
	assertFfmpegAvailable,
	getAudioDurationSeconds,
	getAudioStreamInfo,
	writeSilenceMp3,
} from "./ffmpeg-utils";

/** 後方互換・SRT 同期用の既定シーン間秒数（acrossfade 長と一致） */
export const SCENE_GAP_SEC = 0.2;

export const SCENE_AUDIO_CROSSFADE_SEC = 0.2;

export const NARRATION_FADE_IN_SEC = 0.3;

export const NARRATION_FADE_OUT_SEC = 0.3;

export type MergeMp3Options = {
	scenePaths: string[];
	outPath: string;
	/** シーン間 acrossfade（秒）。既定 SCENE_AUDIO_CROSSFADE_SEC */
	crossfadeSec?: number | undefined;
	/** 全体のフェードイン（秒） */
	fadeInSec?: number | undefined;
	/** 全体のフェードアウト（秒） */
	fadeOutSec?: number | undefined;
	/**
	 * @deprecated crossfade に置き換え。true のときのみ、crossfade の代わりに無音 concat を使う
	 */
	useSilenceGaps?: boolean | undefined;
	/** useSilenceGaps 時の無音長 */
	gapSec?: number | undefined;
};

function runFfmpeg(args: string[]): void {
	const r = spawnSync("ffmpeg", args, {
		stdio: "inherit",
		shell: process.platform === "win32",
		env: process.env,
	});
	if (r.status !== 0) {
		throw new Error(`ffmpeg が失敗しました (exit ${r.status ?? "?"})`);
	}
}

function applyNarrationFadeInOut(
	inputPath: string,
	outPath: string,
	fadeInSec: number,
	fadeOutSec: number,
): void {
	assertFfmpegAvailable();
	const dur = getAudioDurationSeconds(inputPath);
	const outSt = Math.max(0, dur - fadeOutSec);
	const af = `afade=t=in:st=0:d=${String(fadeInSec)},afade=t=out:st=${String(outSt)}:d=${String(fadeOutSec)}`;
	fs.mkdirSync(path.dirname(outPath), {recursive: true});
	runFfmpeg([
		"-y",
		"-i",
		inputPath,
		"-af",
		af,
		"-c:a",
		"libmp3lame",
		"-q:a",
		"2",
		outPath,
	]);
}

/**
 * 複数 mp3 をシーン間 acrossfade で結合し、全体にフェードイン/アウトを適用。
 * `useSilenceGaps` 時のみ従来の無音 concat。
 */
export function mergeSceneMp3sWithGaps(opts: MergeMp3Options): void {
	const scenes = opts.scenePaths;
	if (scenes.length === 0) {
		throw new Error("結合する mp3 がありません");
	}

	const crossfadeSec = opts.crossfadeSec ?? SCENE_AUDIO_CROSSFADE_SEC;
	const fadeInSec = opts.fadeInSec ?? NARRATION_FADE_IN_SEC;
	const fadeOutSec = opts.fadeOutSec ?? NARRATION_FADE_OUT_SEC;
	const useSilence = opts.useSilenceGaps === true;

	if (scenes.length === 1) {
		assertFfmpegAvailable();
		if (!fs.existsSync(scenes[0]!)) {
			throw new Error(`mp3 がありません: ${scenes[0]}`);
		}
		applyNarrationFadeInOut(scenes[0]!, opts.outPath, fadeInSec, fadeOutSec);
		return;
	}

	assertFfmpegAvailable();
	for (const p of scenes) {
		if (!fs.existsSync(p)) {
			throw new Error(`mp3 がありません: ${p}`);
		}
	}

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-merge-"));
	const mergedNoFade = path.join(tmpDir, "merged-nofade.mp3");

	try {
		if (useSilence) {
			const gapSec = opts.gapSec ?? SCENE_GAP_SEC;
			const info = getAudioStreamInfo(scenes[0]!);
			const silencePath = path.join(tmpDir, "gap.mp3");
			writeSilenceMp3(silencePath, gapSec, info);

			const inputPaths: string[] = [];
			for (let i = 0; i < scenes.length; i++) {
				inputPaths.push(scenes[i]!);
				if (i < scenes.length - 1) {
					inputPaths.push(silencePath);
				}
			}

			const n = inputPaths.length;
			const filterParts: string[] = [];
			for (let i = 0; i < n; i++) {
				filterParts.push(`[${String(i)}:a]`);
			}
			const filterComplex =
				filterParts.join("") + `concat=n=${String(n)}:v=0:a=1[aout]`;

			const args: string[] = ["-y"];
			for (const p of inputPaths) {
				args.push("-i", p);
			}
			args.push(
				"-filter_complex",
				filterComplex,
				"-map",
				"[aout]",
				"-c:a",
				"libmp3lame",
				"-q:a",
				"2",
				mergedNoFade,
			);
			runFfmpeg(args);
		} else {
			const d = String(crossfadeSec);
			const n = scenes.length;
			const fcParts: string[] = [];
			let prevLab = "0:a";
			for (let i = 1; i < n; i++) {
				const outLab = i === n - 1 ? "aout" : `m${String(i)}`;
				fcParts.push(
					`[${prevLab}][${String(i)}:a]acrossfade=d=${d}:c1=tri:c2=tri[${outLab}]`,
				);
				prevLab = outLab;
			}
			const filterComplex = fcParts.join(";");
			const ffmArgs = ["-y"];
			for (const p of scenes) {
				ffmArgs.push("-i", p);
			}
			ffmArgs.push(
				"-filter_complex",
				filterComplex,
				"-map",
				"[aout]",
				"-c:a",
				"libmp3lame",
				"-q:a",
				"2",
				mergedNoFade,
			);
			runFfmpeg(ffmArgs);
		}

		applyNarrationFadeInOut(mergedNoFade, opts.outPath, fadeInSec, fadeOutSec);
	} finally {
		try {
			fs.rmSync(tmpDir, {recursive: true, force: true});
		} catch {
			// ignore
		}
	}
}
