/**
 * faster-whisper（Python）でローカル文字起こし → tmp/transcripts/{id}.json
 * 要: pip install -r requirements.txt
 *
 * Usage:
 *   npx tsx src/scripts/transcribe-local.ts --audio tmp/audio/VIDEOID.mp3
 *   npx tsx src/scripts/transcribe-local.ts --audio tmp/audio/VIDEOID.mp3 --force
 *
 * 環境変数 PYTHON / FW_MODEL / FW_DEVICE / FW_COMPUTE_TYPE（任意）
 */
import * as fs from "node:fs";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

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

function resolvePythonArgv0AndRest(): {exe: string; rest: string[]} {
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

function assertPythonAvailable(exe: string, prefix: string[]): void {
	const r = spawnSync(exe, [...prefix, "-c", "print(1)"], {
		encoding: "utf8",
		shell: process.platform === "win32",
		env: process.env,
	});
	if (r.error && (r.error as NodeJS.ErrnoException).code === "ENOENT") {
		throw new Error(
			`Python が見つかりません（${exe}）。Python 3 をインストールするか環境変数 PYTHON を設定してください。`,
		);
	}
	if (r.status !== 0) {
		throw new Error(
			`Python の起動テストに失敗しました: ${r.stderr?.slice(0, 400) ?? ""}`,
		);
	}
}

function main(): void {
	const audioArg = readArgFlag("--audio")?.trim();
	if (!audioArg) {
		throw new Error(
			'--audio で mp3 パスを指定してください（例: --audio tmp/audio/xxxxxxxxxxx.mp3）',
		);
	}

	const force = process.argv.includes("--force");

	const projectRoot = path.resolve(__dirname, "..", "..");
	const resolvedAudio = path.isAbsolute(audioArg)
		? audioArg
		: path.resolve(projectRoot, audioArg);

	if (!fs.existsSync(resolvedAudio)) {
		throw new Error(`音声ファイルがありません: ${resolvedAudio}`);
	}

	const base = path.basename(resolvedAudio, path.extname(resolvedAudio));
	const videoId = base;
	const outDir = path.join(projectRoot, "tmp", "transcripts");
	const outPath = path.join(outDir, `${videoId}.json`);

	fs.mkdirSync(outDir, {recursive: true});

	if (fs.existsSync(outPath) && !force) {
		console.log(
			`[文字起こし] キャッシュありのためスキップ → ${outPath}（再生成は --force）`,
		);
		return;
	}

	const pyScript = path.join(projectRoot, "scripts", "py", "transcribe_faster_whisper.py");
	if (!fs.existsSync(pyScript)) {
		throw new Error(`Python スクリプトが見つかりません: ${pyScript}`);
	}

	const {exe, rest} = resolvePythonArgv0AndRest();
	assertPythonAvailable(exe, rest);

	console.log(`[文字起こし] faster-whisper 実行中…`);
	console.log(`  入力: ${resolvedAudio}`);
	console.log(`  出力: ${outPath}`);

	const result = spawnSync(
		exe,
		[...rest, pyScript, resolvedAudio, outPath],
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
			`faster-whisper が失敗しました (exit ${result.status ?? "?"})。pip install -r requirements.txt を確認してください。`,
		);
	}

	if (!fs.existsSync(outPath)) {
		throw new Error(`出力 JSON が作成されませんでした: ${outPath}`);
	}

	console.log(`[文字起こし] 完了 → ${outPath}（videoId=${videoId}）`);
}

try {
	main();
} catch (e) {
	const message = e instanceof Error ? e.message : String(e);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
}
