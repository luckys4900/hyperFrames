/**
 * LLM 動画スクリプト（tmp/scripts）から edge-tts でナレーション mp3 + SRT を生成・結合。
 *
 * Usage:
 *   npm run tts -- --script tmp/scripts/VIDEOID.json
 *   npm run tts -- --script tmp/scripts/VIDEOID.json --video-id VID
 *   npm run tts -- ... --force
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";

import {getAudioDurationSeconds} from "./lib/ffmpeg-utils";
import {runEdgeTtsScene, resolveEdgeTtsInvocation} from "./lib/edge-tts-exec";
import {
	mergeSceneMp3sWithGaps,
	SCENE_AUDIO_CROSSFADE_SEC,
} from "./lib/merge-audio";
import {mergeSceneSrts} from "./lib/merge-srt";
import {refineNarrationSrtFileWithPhraseSplits} from "./lib/split-cues";
import type {VideoScriptJson} from "../types/videoScript";

function readArgFlag(name: string): string | undefined {
	const prefix = `${name}=`;
	const hitEq = process.argv.find((a) => a.startsWith(prefix));
	if (hitEq) {
		return hitEq.slice(prefix.length);
	}
	const idx = process.argv.indexOf(name);
	if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("-")) {
		return process.argv[idx + 1];
	}
	return undefined;
}

function loadScript(pathAbs: string): VideoScriptJson {
	const raw: unknown = JSON.parse(fs.readFileSync(pathAbs, "utf8"));
	if (!raw || typeof raw !== "object" || !("scenes" in raw)) {
		throw new Error("スクリプト JSON の形式が不正です（title / scenes が必要）。");
	}
	const o = raw as VideoScriptJson;
	if (!Array.isArray(o.scenes) || o.scenes.length === 0) {
		throw new Error("scenes が空です。");
	}
	if (typeof o.title !== "string" || !o.title.trim()) {
		throw new Error("title が空です。");
	}
	return o;
}

function scriptPathToVideoId(p: string): string {
	return path.basename(p, path.extname(p));
}

/** 先頭2シーン=オープニング、末尾2シーン=クロージング（重複時はオープニング優先） */
function pickSceneEdgeTtsProfile(
	k: number,
	n: number,
	env: NodeJS.ProcessEnv,
): {rate: string; pitch: string} {
	const openingR = env.EDGE_TTS_RATE_OPENING?.trim() ?? "+15%";
	const bodyR = env.EDGE_TTS_RATE_BODY?.trim() ?? "+10%";
	const closingR = env.EDGE_TTS_RATE_CLOSING?.trim() ?? "+5%";
	const openingP = env.EDGE_TTS_PITCH_OPENING?.trim() ?? "+5Hz";
	const bodyP = env.EDGE_TTS_PITCH_BODY?.trim() ?? "+0Hz";
	const closingP = env.EDGE_TTS_PITCH_CLOSING?.trim() ?? "-3Hz";

	if (k < 2) {
		return {rate: openingR, pitch: openingP};
	}
	if (n >= 2 && k >= n - 2) {
		return {rate: closingR, pitch: closingP};
	}
	return {rate: bodyR, pitch: bodyP};
}

function main(): void {
	const scriptArg = readArgFlag("--script")?.trim();
	if (!scriptArg) {
		throw new Error(
			'--script で tmp/scripts の JSON パスを指定してください（例: --script tmp/scripts/xxxx.json）',
		);
	}

	const force = process.argv.includes("--force");

	const projectRoot = path.resolve(__dirname, "..", "..");
	const scriptPath = path.isAbsolute(scriptArg)
		? scriptArg
		: path.resolve(projectRoot, scriptArg);

	if (!fs.existsSync(scriptPath)) {
		throw new Error(`スクリプトがありません: ${scriptPath}`);
	}

	const videoIdFlag = readArgFlag("--video-id")?.trim();
	const videoId = videoIdFlag || scriptPathToVideoId(scriptPath);

	const outMp3 = path.join(projectRoot, "tmp", "audio", `${videoId}-narration.mp3`);
	const outSrt = path.join(
		projectRoot,
		"tmp",
		"subtitles",
		`${videoId}-narration.srt`,
	);

	if (
		fs.existsSync(outMp3) &&
		fs.existsSync(outSrt) &&
		!force
	) {
		console.log(
			`[ナレーション] 既に出力ありのためスキップ:\n  ${outMp3}\n  ${outSrt}\n（再生成は --force）`,
		);
		return;
	}

	resolveEdgeTtsInvocation();

	const voice =
		process.env.EDGE_TTS_VOICE?.trim() || "ja-JP-NanamiNeural";

	const script = loadScript(scriptPath);
	const workDir = path.join(projectRoot, "tmp", "work", `${videoId}-tts`);
	fs.mkdirSync(workDir, {recursive: true});

	const scenesToRun: string[] = [];
	for (let i = 0; i < script.scenes.length; i++) {
		const narr = script.scenes[i]!.narration.trim();
		if (!narr) {
			console.warn(`[ナレーション] シーン ${i + 1}: narration が空のためスキップ`);
			continue;
		}
		scenesToRun.push(narr);
	}

	if (scenesToRun.length === 0) {
		throw new Error("読み上げる narration がありません。");
	}

	const totalScenes = scenesToRun.length;
	const sceneMp3s: string[] = [];
	const sceneSrts: string[] = [];

	for (let k = 0; k < scenesToRun.length; k++) {
		const mp3 = path.join(workDir, `scene-${String(k).padStart(3, "0")}.mp3`);
		const srt = path.join(workDir, `scene-${String(k).padStart(3, "0")}.srt`);

		const {rate, pitch} = pickSceneEdgeTtsProfile(
			k,
			totalScenes,
			process.env,
		);

		runEdgeTtsScene({
			text: scenesToRun[k]!,
			writeMedia: mp3,
			writeSubtitles: srt,
			voice,
			rate,
			pitch,
			sceneIndex: k,
			totalScenes,
		});

		sceneMp3s.push(mp3);
		sceneSrts.push(srt);
	}

	const durations: number[] = [];
	for (const mp of sceneMp3s) {
		durations.push(getAudioDurationSeconds(mp));
	}

	console.log(
		`[ナレーション] mp3 結合中（シーン間 acrossfade ${String(SCENE_AUDIO_CROSSFADE_SEC)}s）…`,
	);
	fs.mkdirSync(path.dirname(outMp3), {recursive: true});
	mergeSceneMp3sWithGaps({
		scenePaths: sceneMp3s,
		outPath: outMp3,
		crossfadeSec: SCENE_AUDIO_CROSSFADE_SEC,
	});

	console.log(`[ナレーション] SRT 結合・タイムスタンプ調整中…`);
	fs.mkdirSync(path.dirname(outSrt), {recursive: true});
	mergeSceneSrts({
		sceneSrtPaths: sceneSrts,
		sceneDurationsSec: durations,
		crossfadeSec: SCENE_AUDIO_CROSSFADE_SEC,
		outPath: outSrt,
	});

	refineNarrationSrtFileWithPhraseSplits(outSrt);

	try {
		fs.rmSync(workDir, {recursive: true, force: true});
	} catch {
		// ignore
	}

	console.log(`[ナレーション] 完了:`);
	console.log(`  ${outMp3}`);
	console.log(`  ${outSrt}`);
}

try {
	main();
} catch (e) {
	const message = e instanceof Error ? e.message : String(e);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
}
