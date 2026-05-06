/**
 * YouTube 音声ダウンロード（yt-dlp）→ OpenAI Whisper 全文書き起こし。
 * Requires: yt-dlp on PATH, OPENAI_API_KEY in env (see env.example).
 *
 * Usage:
 *   npm run transcribe:openai -- --url "https://www.youtube.com/watch?v=..."
 *   npm run transcribe:openai -- --url "..." --language ja
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

import {transcribeAudioVerboseJson} from "./lib/whisper-openai";
import {extractYouTubeVideoId} from "./lib/youtube-url";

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

async function main(): Promise<void> {
	const url = readArgFlag("--url");
	if (!url?.trim()) {
		throw new Error('YouTube URL を指定してください（例: --url "https://www.youtube.com/watch?v=xxxx"）');
	}

	const videoId = extractYouTubeVideoId(url);
	if (!videoId) {
		throw new Error(`YouTube の動画 ID を URL から解釈できませんでした: ${url}`);
	}

	const language = readArgFlag("--language")?.trim() || process.env.OPENAI_WHISPER_LANGUAGE;

	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey) {
		throw new Error("OPENAI_API_KEY が未設定です。.env を参照してください。");
	}

	const projectRoot = path.resolve(__dirname, "..", "..");
	const audioDir = path.join(projectRoot, "tmp", "audio");
	const transcriptDir = path.join(projectRoot, "tmp", "transcripts");
	fs.mkdirSync(audioDir, {recursive: true});
	fs.mkdirSync(transcriptDir, {recursive: true});

	const audioOutPattern = path.join("tmp", "audio", `${videoId}.%(ext)s`);

	console.log(`yt-dlp で音声取得 → ${audioOutPattern}`);

	const ytdlp = spawnSync(
		"yt-dlp",
		[
			"-x",
			"--audio-format",
			"mp3",
			"-o",
			audioOutPattern,
			"--no-playlist",
			url.trim(),
		],
		{
			cwd: projectRoot,
			stdio: "inherit",
			env: process.env,
			shell: process.platform === "win32",
		},
	);

	if (ytdlp.error) {
		throw ytdlp.error;
	}
	if (ytdlp.status !== 0) {
		throw new Error(
			`yt-dlp が失敗しました (exit ${ytdlp.status ?? "?"})。PATH に yt-dlp が入っているか確認してください。`,
		);
	}

	const mp3Path = path.join(audioDir, `${videoId}.mp3`);
	if (!fs.existsSync(mp3Path)) {
		throw new Error(
			`音声ファイルが見つかりません: ${mp3Path}（yt-dlp の出力パスを確認）`,
		);
	}

	console.log(`Whisper API で書き起こし中… (${mp3Path})`);

	const verbose = await transcribeAudioVerboseJson({
		apiKey,
		audioPath: mp3Path,
		language: language || undefined,
	});

	const outPath = path.join(transcriptDir, `${videoId}.json`);
	const payload = {
		_meta: {
			videoId,
			sourceUrl: url.trim(),
			audioFile: path.relative(projectRoot, mp3Path).split(path.sep).join("/"),
			transcribedAt: new Date().toISOString(),
			language: language ?? null,
		},
		whisper: verbose,
	};

	fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");
	console.log(`書き起こし保存 → ${outPath}`);
}

main().catch((err) => {
	const message = err instanceof Error ? err.message : String(err);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
});
