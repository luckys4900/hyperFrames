/**
 * URL→動画パイプラインの前提ツールを検査し、不足時はインストールのヒントを表示する。
 *
 * Usage: npx tsx src/scripts/check-prerequisites.ts
 */
import {spawnSync} from "node:child_process";

type Level = "ok" | "warn" | "fail";

type Row = {
	name: string;
	level: Level;
	detail: string;
	hint: string;
};

const RECOMMENDED = {
	node: "20.x または 22.x（18 LTS でも可）",
	npm: "10.x 以上",
	ytDlp: "2024.12.23 以降の定期更新版（`yt-dlp -U`）",
	ffmpeg: "6.1 以降（ffprobe 同梱。7.x 可）",
	python: "3.10 〜 3.12 推奨",
	edgeTts: "6.1.0 以上（requirements.txt 準拠）",
	fasterWhisper: "1.0.0 以上",
	ollama: "0.5 以降（最新安定版推奨）",
} as const;

function shellFlag(): boolean {
	return process.platform === "win32";
}

function run(
	cmd: string,
	args: string[],
): {ok: boolean; out: string} {
	const r = spawnSync(cmd, args, {
		encoding: "utf8",
		shell: shellFlag(),
		env: process.env,
	});
	const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
	const ok = !r.error && r.status === 0;
	return {ok, out: out.slice(0, 280)};
}

function resolvePythonForCheck(): {exe: string; rest: string[]} {
	const fromEnv = process.env.PYTHON?.trim();
	if (fromEnv) {
		const parts = fromEnv.split(/\s+/).filter(Boolean);
		if (parts.length === 0) {
			return {exe: "python", rest: []};
		}
		return {exe: parts[0]!, rest: parts.slice(1)};
	}
	if (process.platform === "win32") {
		return {exe: "py", rest: ["-3"]};
	}
	return {exe: "python3", rest: []};
}

function tryEdgeTtsHelp(): {ok: boolean; detail: string} {
	const a = run("edge-tts", ["--help"]);
	if (a.ok) {
		return {ok: true, detail: "コマンド `edge-tts` が利用可能"};
	}
	const {exe, rest} = resolvePythonForCheck();
	const b = run(exe, [...rest, "-m", "edge_tts", "--help"]);
	if (b.ok) {
		return {
			ok: true,
			detail: `\`${exe} ${rest.join(" ")} -m edge_tts\` が利用可能`,
		};
	}
	return {ok: false, detail: "edge-tts を認識できません"};
}

function main(): void {
	const rows: Row[] = [];

	// Node / npm
	const nodeV = process.version;
	const nodeMajor = Number.parseInt(nodeV.replace(/^v/, "").split(".")[0] ?? "0", 10);
	const nodeOk = Number.isFinite(nodeMajor) && nodeMajor >= 18;
	rows.push({
		name: "Node.js",
		level: nodeOk ? "ok" : "warn",
		detail: `現在: ${nodeV}（推奨: ${RECOMMENDED.node}）`,
		hint: nodeOk
			? "問題なし"
			: "https://nodejs.org/ から LTS を導入し、ターミナルを開き直してください。",
	});

	const npmV = run("npm", ["--version"]);
	rows.push({
		name: "npm",
		level: npmV.ok ? "ok" : "warn",
		detail: npmV.ok ? `バージョン ${npmV.out.split("\n")[0]}` : "取得失敗",
		hint: npmV.ok
			? `推奨: ${RECOMMENDED.npm}`
			: "Node に同梱されています。PATH を確認してください。",
	});

	// yt-dlp
	const ytdlp = run("yt-dlp", ["--version"]);
	rows.push({
		name: "yt-dlp",
		level: ytdlp.ok ? "ok" : "fail",
		detail: ytdlp.ok ? ytdlp.out.split("\n")[0] ?? ytdlp.out : "見つかりません",
		hint: ytdlp.ok
			? `推奨: ${RECOMMENDED.ytDlp}（更新: yt-dlp -U）`
			: "PowerShell: `winget install yt-dlp` または https://github.com/yt-dlp/yt-dlp の zip を PATH へ。",
	});

	// ffmpeg / ffprobe
	const ffm = run("ffmpeg", ["-version"]);
	const ffp = run("ffprobe", ["-version"]);
	rows.push({
		name: "ffmpeg",
		level: ffm.ok ? "ok" : "fail",
		detail: ffm.ok ? ffm.out.split("\n")[0] ?? ffm.out : "見つかりません",
		hint: ffm.ok
			? `推奨: ${RECOMMENDED.ffmpeg}`
			: "https://www.gyan.dev/ffmpeg/builds/ の full build 等を導入し PATH を通す。",
	});
	rows.push({
		name: "ffprobe",
		level: ffp.ok ? "ok" : "fail",
		detail: ffp.ok ? ffp.out.split("\n")[0] ?? ffp.out : "見つかりません",
		hint: ffp.ok
			? "ffmpeg と同梱の場合が多いです。"
			: "ffmpeg パッジと同時にインストールしてください。",
	});

	// Python
	const {exe: pyExe, rest: pyRest} = resolvePythonForCheck();
	const pyHello = run(pyExe, [...pyRest, "-c", "import sys; print(sys.version)"]);
	rows.push({
		name: "Python",
		level: pyHello.ok ? "ok" : "fail",
		detail: pyHello.ok ? pyHello.out.split("\n")[0] ?? pyHello.out : "起動できません",
		hint: pyHello.ok
			? `推奨: ${RECOMMENDED.python}。上記が使われています（別版なら環境変数 PYTHON を設定）。`
			: "https://www.python.org/ から Python 3 を導入。Windows は `py -3` を推奨。",
	});

	// faster-whisper
	let fwOk = false;
	let fwDetail = "import 失敗";
	if (pyHello.ok) {
		const fw = run(pyExe, [
			...pyRest,
			"-c",
			"import faster_whisper as f; print(getattr(f,'__version__','unknown'))",
		]);
		fwOk = fw.ok;
		fwDetail = fw.ok ? `faster-whisper ${fw.out.trim()}` : fw.out || fwDetail;
	}
	rows.push({
		name: "faster-whisper (Python)",
		level: fwOk ? "ok" : "fail",
		detail: fwDetail,
		hint: fwOk
			? `推奨: ${RECOMMENDED.fasterWhisper}`
			: "プロジェクト直下で: `pip install -r requirements.txt`（推奨: 仮想環境）。",
	});

	// edge-tts
	const edge = tryEdgeTtsHelp();
	rows.push({
		name: "edge-tts",
		level: edge.ok ? "ok" : "fail",
		detail: edge.detail,
		hint: edge.ok
			? `推奨: ${RECOMMENDED.edgeTts}`
			: "`pip install edge-tts`。PATH に無い場合も `python -m edge_tts` で動作します。",
	});

	// Ollama（未取得は警告。OpenRouter のみ使う場合はスキップ可）
	const ollama = run("ollama", ["--version"]);
	rows.push({
		name: "Ollama",
		level: ollama.ok ? "ok" : "warn",
		detail: ollama.ok ? ollama.out.split("\n")[0] ?? ollama.out : "CLI 未検出",
		hint: ollama.ok
			? `推奨: ${RECOMMENDED.ollama}。バックグラウンドで ollama serve を動かし、ollama pull で OLLAMA_MODEL を取得してください。`
			: "ローカル LLM 用: https://ollama.com/ 。OpenRouter のみ使う場合は .env で LLM_PROVIDER=openrouter と OPENROUTER_API_KEY を設定。",
	});

	// Remotion CLI（`--version` は exit 1 のため `versions` を使用）
	const rem = run("npx", ["remotion", "versions"]);
	rows.push({
		name: "npx remotion",
		level: rem.ok ? "ok" : "warn",
		detail: rem.ok ? rem.out.split("\n")[0] ?? rem.out : "取得失敗",
		hint: rem.ok
			? "`npm install` 済みであれば問題ありません。"
			: "`npm install` をプロジェクト直下で実行してください。",
	});

	console.log("前提条件チェック（URL → 動画パイプライン）\n");
	for (const r of rows) {
		const mark =
			r.level === "ok" ? "[ OK ]" : r.level === "warn" ? "[警告]" : "[要対応]";
		console.log(`${mark} ${r.name}`);
		console.log(`       ${r.detail}`);
		if (r.level !== "ok") {
			console.log(`       → ${r.hint}`);
		}
		console.log("");
	}

	const hasFail = rows.some((r) => r.level === "fail");
	if (hasFail) {
		console.log(
			"いずれかが「要対応」のため、上記を解消してから `npm run url` を実行してください。",
		);
		process.exitCode = 1;
	} else {
		console.log("必須項目は満たしています（警告のみの項目は用途に応じて対応）。");
		process.exitCode = 0;
	}
}

try {
	main();
} catch (e) {
	const message = e instanceof Error ? e.message : String(e);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
}
