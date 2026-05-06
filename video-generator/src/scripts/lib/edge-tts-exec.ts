/**
 * Microsoft Edge TTS（edge-tts）を spawn で実行するラッパー。
 * テキストが長い場合は一時ファイルに書いて `-f` で渡す。
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

function resolvePythonLauncher(): {exe: string; rest: string[]} {
	const fromEnv = process.env.PYTHON?.trim();
	if (fromEnv) {
		const parts = fromEnv.split(/\s+/).filter(Boolean);
		if (parts.length === 0) {
			throw new Error("PYTHON 環境変数が空です。");
		}
		return {exe: parts[0]!, rest: parts.slice(1)};
	}
	if (process.platform === "win32") {
		return {exe: "py", rest: ["-3"]};
	}
	return {exe: "python3", rest: []};
}

export type EdgeTtsInvocation = {
	argv0: string;
	prefixArgs: string[];
};

let cached: EdgeTtsInvocation | null = null;

/** edge-tts コマンドまたは python -m edge_tts を解決 */
export function resolveEdgeTtsInvocation(): EdgeTtsInvocation {
	if (cached) {
		return cached;
	}

	const tryHelp = (argv0: string, prefix: string[]) =>
		spawnSync(argv0, [...prefix, "--help"], {
			encoding: "utf8",
			shell: process.platform === "win32",
			env: process.env,
		});

	const a = tryHelp("edge-tts", []);
	if (!a.error && a.status === 0) {
		cached = {argv0: "edge-tts", prefixArgs: []};
		return cached;
	}

	const {exe, rest} = resolvePythonLauncher();
	const b = tryHelp(exe, [...rest, "-m", "edge_tts"]);
	if (!b.error && b.status === 0) {
		cached = {argv0: exe, prefixArgs: [...rest, "-m", "edge_tts"]};
		return cached;
	}

	throw new Error(
		"edge-tts が利用できません。次を実行してください: pip install edge-tts\n" +
			"（PATH に edge-tts が無い場合は python -m edge_tts が使えます）",
	);
}

export type RunEdgeTtsSceneOptions = {
	text: string;
	writeMedia: string;
	writeSubtitles: string;
	voice: string;
	rate: string;
	/** 例: +5Hz / -3Hz — 未指定・空なら edge-tts 既定 */
	pitch?: string | undefined;
	sceneIndex: number;
	totalScenes: number;
};

export function runEdgeTtsScene(opts: RunEdgeTtsSceneOptions): void {
	const inv = resolveEdgeTtsInvocation();
	fs.mkdirSync(path.dirname(opts.writeMedia), {recursive: true});
	fs.mkdirSync(path.dirname(opts.writeSubtitles), {recursive: true});

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "edge-tts-"));
	const textFile = path.join(tmpDir, "input.txt");
	fs.writeFileSync(textFile, opts.text, "utf8");

	console.log(
		`[edge-tts] シーン ${opts.sceneIndex + 1}/${opts.totalScenes} 生成中...`,
	);

	const args = [
		...inv.prefixArgs,
		"-f",
		textFile,
		"--write-media",
		opts.writeMedia,
		"--write-subtitles",
		opts.writeSubtitles,
		"--voice",
		opts.voice,
		`--rate=${opts.rate}`,
	];
	const pitch = opts.pitch?.trim();
	if (pitch) {
		args.push(`--pitch=${pitch}`);
	}

	const r = spawnSync(inv.argv0, args, {
		stdio: "inherit",
		// Windows で +% 等が誤解釈されないよう shell は使わない（edge-tts は .exe / PATH 解決で起動）
		shell: false,
		env: process.env,
	});

	try {
		fs.rmSync(tmpDir, {recursive: true, force: true});
	} catch {
		// ignore
	}

	if (r.status !== 0) {
		throw new Error(`edge-tts が失敗しました (exit ${r.status ?? "?"})`);
	}
}
