/**
 * YouTube から音声 mp3 を抽出し、可能なら自動字幕（日本語）を JSON 保存する。
 * 要: PATH に yt-dlp
 *
 * Usage: npx tsx src/scripts/fetch-audio.ts --url <YouTube URL>
 */
import * as fs from "node:fs";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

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

function assertYtDlpAvailable(): void {
	const r = spawnSync("yt-dlp", ["--version"], {
		encoding: "utf8",
		shell: process.platform === "win32",
		env: process.env,
	});
	if (r.error && (r.error as NodeJS.ErrnoException).code === "ENOENT") {
		throw new Error(
			"yt-dlp が見つかりません。https://github.com/yt-dlp/yt-dlp をインストールし PATH を通してください。",
		);
	}
	if (r.status !== 0) {
		throw new Error(
			`yt-dlp の起動に失敗しました: ${r.stderr?.slice(0, 400) ?? r.signal ?? "unknown"}`,
		);
	}
}

function findJaSubtitleFile(dir: string, videoId: string): string | null {
	if (!fs.existsSync(dir)) {
		return null;
	}
	const names = fs.readdirSync(dir);
	const match = names.find(
		(n) =>
			n.includes(videoId) &&
			n.includes(".ja") &&
			(n.endsWith(".json3") || n.endsWith(".json") || n.endsWith(".srv3")),
	);
	return match ? path.join(dir, match) : null;
}

function main(): void {
	const url = readArgFlag("--url")?.trim();
	if (!url) {
		throw new Error(
			'--url を指定してください（例: --url "https://www.youtube.com/watch?v=xxxx"）',
		);
	}

	const videoId = extractYouTubeVideoId(url);
	if (!videoId) {
		throw new Error(`YouTube の動画 ID を URL から解釈できませんでした: ${url}`);
	}

	assertYtDlpAvailable();

	const projectRoot = path.resolve(__dirname, "..", "..");
	const audioDir = path.join(projectRoot, "tmp", "audio");
	const subDir = path.join(projectRoot, "tmp", "subtitles");
	fs.mkdirSync(audioDir, {recursive: true});
	fs.mkdirSync(subDir, {recursive: true});

	const audioPattern = path.join("tmp", "audio", `${videoId}.%(ext)s`);

	console.log(`[音声抽出] yt-dlp で mp3 を取得 → ${audioPattern.replace(/\\/g, "/")}`);

	const audioResult = spawnSync(
		"yt-dlp",
		[
			"-x",
			"--audio-format",
			"mp3",
			"-o",
			audioPattern,
			"--no-playlist",
			"--no-warnings",
			url,
		],
		{
			cwd: projectRoot,
			stdio: "inherit",
			env: process.env,
			shell: process.platform === "win32",
		},
	);

	if (audioResult.error) {
		throw audioResult.error;
	}
	if (audioResult.status !== 0) {
		throw new Error(`yt-dlp（音声）が失敗しました (exit ${audioResult.status ?? "?"})`);
	}

	const mp3Path = path.join(audioDir, `${videoId}.mp3`);
	if (!fs.existsSync(mp3Path)) {
		throw new Error(`音声ファイルが見つかりません: ${mp3Path}`);
	}

	console.log(`[音声抽出] 完了 → ${mp3Path}`);

	console.log(`[自動字幕] 日本語を取得試行 → tmp/subtitles/${videoId}.ja.json`);

	const subOutTemplate = `tmp/subtitles/%(id)s.%(ext)s`;

	const subResult = spawnSync(
		"yt-dlp",
		[
			"--write-auto-sub",
			"--sub-langs",
			"ja",
			"--convert-subs",
			"json3",
			"--skip-download",
			"-o",
			subOutTemplate,
			"--no-playlist",
			"--no-warnings",
			url,
		],
		{
			cwd: projectRoot,
			stdio: "inherit",
			env: process.env,
			shell: process.platform === "win32",
		},
	);

	if (subResult.error) {
		console.warn(
			`[自動字幕] yt-dlp エラー: ${subResult.error.message}（字幕はスキップ）`,
		);
	} else if (subResult.status !== 0) {
		console.warn(
			`[自動字幕] yt-dlp exit ${subResult.status}（自動字幕が無い場合があります）`,
		);
	}

	const found = findJaSubtitleFile(subDir, videoId);
	const targetJaJson = path.join(subDir, `${videoId}.ja.json`);

	if (found && fs.existsSync(found)) {
		try {
			const raw = fs.readFileSync(found, "utf8");
			const data: unknown = JSON.parse(raw);
			fs.writeFileSync(targetJaJson, JSON.stringify(data, null, 2), "utf8");
			console.log(`[自動字幕] 保存 → ${targetJaJson}`);
		} catch (e) {
			console.warn(
				`[自動字幕] JSON 変換に失敗 — 生ファイルをコピーします: ${String(e)}`,
			);
			fs.copyFileSync(found, targetJaJson);
			console.log(`[自動字幕] コピー → ${targetJaJson}`);
		}
	} else {
		console.warn(
			`[自動字幕] ファイルが見つかりませんでした（取得できない動画・言語の可能性）`,
		);
	}
}

try {
	main();
} catch (e) {
	const message = e instanceof Error ? e.message : String(e);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
}
