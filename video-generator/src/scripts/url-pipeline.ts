/**
 * YouTube URL から音声抽出 → 文字起こし → スクリプト → edge-tts → Remotion 横型レンダーまで一括実行。
 *
 * Usage:
 *   npm run url -- --url "https://www.youtube.com/watch?v=VIDEO_ID"
 *   npm run url -- --url "..." --skip-tts --output tmp/out.mp4
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

import {audioAbsolutePublicPath} from "../lib/audioPath";
import {LANDSCAPE_VIDEO_COMPOSITION_ID} from "../compositions/landscapeVideoSpecs";
import type {LandscapeUrlVideoInputProps} from "../types/urlVideo";
import type {VideoScriptJson} from "../types/videoScript";
import {
	artifactLooksReady,
	clearCacheFile,
	markStepDone,
} from "./lib/cache-manager";
import {
	logStepSkipped,
	runPipelineStep,
	spawnTsxScript,
} from "./lib/pipeline-runner";
import {extractYouTubeVideoId} from "./lib/youtube-url";
import {assignLandscapeCaptionPositions} from "./lib/assign-landscape-cue-positions";
import {resolveSceneImageUrl} from "./lib/image-suggestion";
import {resolveLandscapeBgmFromEnv} from "../lib/landscapeBgmEnv";
import {parseSrt} from "./lib/merge-srt";
import type {CaptionCue} from "../types/captions";

const TOTAL_STEPS = 6;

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

function shouldSkipScript(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--skip-script=false" || l === "--skip-script=0") {
			return false;
		}
		if (
			l === "--skip-script" ||
			l === "--skip-script=true" ||
			l === "--skip-script=1"
		) {
			return true;
		}
	}
	return false;
}

function shouldSkipTts(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--skip-tts=false" || l === "--skip-tts=0") {
			return false;
		}
		if (l === "--skip-tts" || l === "--skip-tts=true" || l === "--skip-tts=1") {
			return true;
		}
	}
	return false;
}

function shouldSkipRender(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--skip-render=false" || l === "--skip-render=0") {
			return false;
		}
		if (
			l === "--skip-render" ||
			l === "--skip-render=true" ||
			l === "--skip-render=1"
		) {
			return true;
		}
	}
	return false;
}

function deleteIfExists(filePath: string): void {
	if (fs.existsSync(filePath)) {
		fs.unlinkSync(filePath);
	}
}

function wipeArtifactsForForce(
	projectRoot: string,
	videoId: string,
	outputMp4: string,
): void {
	deleteIfExists(path.join(projectRoot, "tmp", "audio", `${videoId}.mp3`));
	deleteIfExists(path.join(projectRoot, "tmp", "transcripts", `${videoId}.json`));
	deleteIfExists(path.join(projectRoot, "tmp", "scripts", `${videoId}.json`));
	deleteIfExists(path.join(projectRoot, "tmp", "audio", `${videoId}-narration.mp3`));
	deleteIfExists(
		path.join(projectRoot, "tmp", "subtitles", `${videoId}-narration.srt`),
	);
	deleteIfExists(outputMp4);
	const propsSide = path.join(
		projectRoot,
		"tmp",
		"cache",
		`${videoId}-landscape-props.json`,
	);
	deleteIfExists(propsSide);
}

function toCliRelative(projectRoot: string, filePath: string): string {
	return path.relative(projectRoot, filePath).split(path.sep).join("/");
}

function loadScriptJson(projectRoot: string, videoId: string): VideoScriptJson {
	const p = path.join(projectRoot, "tmp", "scripts", `${videoId}.json`);
	const raw: unknown = JSON.parse(fs.readFileSync(p, "utf8"));
	const o = raw as VideoScriptJson;
	if (!o.title || !Array.isArray(o.scenes)) {
		throw new Error(`スクリプト JSON が不正です: ${p}`);
	}
	return o;
}

function landscapePropsFromScript(
	projectRoot: string,
	videoId: string,
	script: VideoScriptJson,
	srtText: string,
): LandscapeUrlVideoInputProps {
	const cuesRaw: CaptionCue[] = parseSrt(srtText).map((c) => ({
		text: c.text,
		startSec: c.startSec,
		endSec: c.endSec,
	}));
	const cues = assignLandscapeCaptionPositions(cuesRaw, script);

	const fallbackImg =
		script.scenes
			.map((s) => resolveSceneImageUrl(s.imageUrl?.trim() || ""))
			.find(Boolean) ||
		"https://picsum.photos/seed/landscape-hd/1280/720";

	const description =
		script.scenes
			.map((s) => s.displayText?.trim())
			.filter(Boolean)
			.join("\n\n") || script.title;

	const sceneRows: {imageUrl: string; displayText: string}[] =
		script.scenes.length > 0
			? script.scenes.map((s) => ({
					imageUrl:
						resolveSceneImageUrl(s.imageUrl?.trim() || "") || fallbackImg,
					displayText: s.displayText?.trim() || s.narration.trim(),
				}))
			: [
					{
						imageUrl: fallbackImg,
						displayText: description,
					},
				];

	const fromEnv = resolveLandscapeBgmFromEnv(projectRoot);

	return {
		id: videoId,
		title: script.title,
		description,
		imageUrl: sceneRows[0]?.imageUrl ?? fallbackImg,
		contentScenes: sceneRows,
		captionCues: cues.length > 0 ? cues : undefined,
		hasVoiceover: true,
		audioAbsPath: audioAbsolutePublicPath(projectRoot, videoId),
		voiceoverMeta: {
			enabled: true,
			delayFrames: 0,
			durationSec: 0,
			totalFrames: 0,
		},
		...fromEnv,
	};
}

function runRemotionLandscapeRender(
	projectRoot: string,
	outMp4: string,
	propsFile: string,
): void {
	const entryRel = path.join("src", "index.ts").split(path.sep).join("/");
	const result = spawnSync(
		"npx",
		[
			"remotion",
			"render",
			entryRel,
			LANDSCAPE_VIDEO_COMPOSITION_ID,
			toCliRelative(projectRoot, outMp4),
			`--props=${toCliRelative(projectRoot, propsFile)}`,
		],
		{
			cwd: projectRoot,
			stdio: "inherit",
			env: process.env,
			shell: process.platform === "win32",
		},
	);
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(
			`Remotion render が終了コード ${result.status ?? "?"} で失敗しました`,
		);
	}
}

async function main(): Promise<void> {
	const argv = process.argv.slice(2);
	const url = readArgFlag("--url")?.trim();
	if (!url) {
		throw new Error(
			'--url を指定してください（例: --url "https://www.youtube.com/watch?v=xxxx"）',
		);
	}

	const videoId = extractYouTubeVideoId(url);
	if (!videoId) {
		throw new Error(`YouTube の動画 ID を解釈できませんでした: ${url}`);
	}

	const force = argv.includes("--force");
	const skipScript = shouldSkipScript(argv);
	const skipTts = shouldSkipTts(argv);
	const skipRender = shouldSkipRender(argv);

	const projectRoot = path.resolve(__dirname, "..", "..");

	const outFromFlag = readArgFlag("--output")?.trim();
	const outputMp4 = outFromFlag
		? path.isAbsolute(outFromFlag)
			? outFromFlag
			: path.resolve(projectRoot, outFromFlag)
		: path.join(projectRoot, "output", `${videoId}.mp4`);

	fs.mkdirSync(path.dirname(outputMp4), {recursive: true});

	if (force) {
		clearCacheFile(projectRoot, videoId);
		wipeArtifactsForForce(projectRoot, videoId, outputMp4);
	}

	const scriptPath = path.join(projectRoot, "tmp", "scripts", `${videoId}.json`);
	const narrMp3 = path.join(projectRoot, "tmp", "audio", `${videoId}-narration.mp3`);
	const narrSrt = path.join(
		projectRoot,
		"tmp",
		"subtitles",
		`${videoId}-narration.srt`,
	);

	if (skipScript && !fs.existsSync(scriptPath)) {
		throw new Error(`--skip-script ですが次がありません: ${scriptPath}`);
	}
	if (skipTts && (!fs.existsSync(narrMp3) || !fs.existsSync(narrSrt))) {
		throw new Error(
			`--skip-tts ですがナレーションがありません:\n  ${narrMp3}\n  ${narrSrt}`,
		);
	}

	await runPipelineStep({
		stepIndex: 1,
		totalSteps: TOTAL_STEPS,
		label: "URL解析",
		fn: () => {
			/* videoId は上で検証済み */
		},
	});

	const audioMp3 = path.join(projectRoot, "tmp", "audio", `${videoId}.mp3`);

	if (
		!force &&
		artifactLooksReady("audio", projectRoot, videoId)
	) {
		logStepSkipped(2, TOTAL_STEPS, "音声抽出", "既存ファイルを利用");
	} else {
		await runPipelineStep({
			stepIndex: 2,
			totalSteps: TOTAL_STEPS,
			label: "音声抽出",
			fn: () => {
				spawnTsxScript(projectRoot, path.join("src", "scripts", "fetch-audio.ts"), [
					"--url",
					url,
				]);
				if (!fs.existsSync(audioMp3)) {
					throw new Error(`音声がありません: ${audioMp3}`);
				}
			},
		});
		markStepDone(
			projectRoot,
			videoId,
			"audio",
			path.relative(projectRoot, audioMp3).split(path.sep).join("/"),
			url,
		);
	}

	const transcriptJson = path.join(projectRoot, "tmp", "transcripts", `${videoId}.json`);
	if (
		!force &&
		artifactLooksReady("transcript", projectRoot, videoId)
	) {
		logStepSkipped(3, TOTAL_STEPS, "文字起こし", "既存ファイルを利用");
	} else {
		await runPipelineStep({
			stepIndex: 3,
			totalSteps: TOTAL_STEPS,
			label: "文字起こし",
			fn: () => {
				const args = [
					"--audio",
					path.relative(projectRoot, audioMp3).split(path.sep).join("/"),
				];
				if (force) {
					args.push("--force");
				}
				spawnTsxScript(projectRoot, path.join("src", "scripts", "transcribe-local.ts"), args);
				if (!fs.existsSync(transcriptJson)) {
					throw new Error(`文字起こし JSON がありません: ${transcriptJson}`);
				}
			},
		});
		markStepDone(
			projectRoot,
			videoId,
			"transcript",
			path.relative(projectRoot, transcriptJson).split(path.sep).join("/"),
		);
	}

	if (skipScript) {
		logStepSkipped(4, TOTAL_STEPS, "スクリプト生成", "--skip-script");
	} else if (
		!force &&
		artifactLooksReady("script", projectRoot, videoId)
	) {
		logStepSkipped(4, TOTAL_STEPS, "スクリプト生成", "既存ファイルを利用");
	} else {
		await runPipelineStep({
			stepIndex: 4,
			totalSteps: TOTAL_STEPS,
			label: "スクリプト生成",
			fn: () => {
				spawnTsxScript(
					projectRoot,
					path.join("src", "scripts", "generate-script-llm.ts"),
					[
						"--transcript",
						path
							.relative(projectRoot, transcriptJson)
							.split(path.sep)
							.join("/"),
						"--video-id",
						videoId,
					],
				);
				if (!fs.existsSync(scriptPath)) {
					throw new Error(`スクリプト JSON がありません: ${scriptPath}`);
				}
			},
		});
		markStepDone(
			projectRoot,
			videoId,
			"script",
			path.relative(projectRoot, scriptPath).split(path.sep).join("/"),
		);
	}

	if (skipTts) {
		logStepSkipped(5, TOTAL_STEPS, "ナレーション生成", "--skip-tts");
	} else if (!force && artifactLooksReady("tts", projectRoot, videoId)) {
		logStepSkipped(5, TOTAL_STEPS, "ナレーション生成", "既存ファイルを利用");
	} else {
		await runPipelineStep({
			stepIndex: 5,
			totalSteps: TOTAL_STEPS,
			label: "ナレーション生成",
			fn: () => {
				const args = [
					"--script",
					path.relative(projectRoot, scriptPath).split(path.sep).join("/"),
					"--video-id",
					videoId,
				];
				if (force) {
					args.push("--force");
				}
				spawnTsxScript(
					projectRoot,
					path.join("src", "scripts", "edge-tts-wrapper.ts"),
					args,
				);
				if (!artifactLooksReady("tts", projectRoot, videoId)) {
					throw new Error("ナレーション mp3 / srt が生成されませんでした。");
				}
			},
		});
		markStepDone(
			projectRoot,
			videoId,
			"tts",
			`${path.relative(projectRoot, narrMp3).split(path.sep).join("/")}`,
		);
	}

	if (skipRender) {
		logStepSkipped(6, TOTAL_STEPS, "Remotion レンダー", "--skip-render");
		console.log(
			`\nパイプライン停止（--skip-render） — TTS まで完了。出力先の指定: ${outputMp4}`,
		);
		return;
	}

	if (
		!force &&
		artifactLooksReady("render", projectRoot, videoId, {outputMp4})
	) {
		logStepSkipped(6, TOTAL_STEPS, "Remotion レンダー", "既存ファイルを利用");
		console.log(
			`\n成功: 既存の出力を使用しました → ${outputMp4}`,
		);
		return;
	}

	await runPipelineStep({
		stepIndex: 6,
		totalSteps: TOTAL_STEPS,
		label: "Remotion レンダー",
		fn: () => {
			const script = loadScriptJson(projectRoot, videoId);
			const srtText = fs.readFileSync(narrSrt, "utf8");
			const props = landscapePropsFromScript(projectRoot, videoId, script, srtText);
			const propsFile = path.join(
				projectRoot,
				"tmp",
				"cache",
				`${videoId}-landscape-props.json`,
			);
			fs.mkdirSync(path.dirname(propsFile), {recursive: true});
			fs.writeFileSync(propsFile, JSON.stringify(props, null, 2), "utf8");

			const destAudio = audioAbsolutePublicPath(projectRoot, videoId);
			fs.mkdirSync(path.dirname(destAudio), {recursive: true});
			fs.copyFileSync(narrMp3, destAudio);

			runRemotionLandscapeRender(projectRoot, outputMp4, propsFile);
			if (!fs.existsSync(outputMp4)) {
				throw new Error(`MP4 が書き込まれませんでした: ${outputMp4}`);
			}
		},
	});
	markStepDone(
		projectRoot,
		videoId,
		"render",
		path.relative(projectRoot, outputMp4).split(path.sep).join("/"),
	);

	console.log(`\n成功: 出力動画を生成しました → ${outputMp4}`);
}

main().catch((err) => {
	const message = err instanceof Error ? err.message : String(err);
	console.error(`\nエラー: ${message}`);
	process.exitCode = 1;
});
