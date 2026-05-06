/**
 * 文字起こし JSON → LLM で動画スクリプト（tmp/scripts/{videoId}.json）
 *
 * Usage:
 *   npx tsx src/scripts/generate-script-llm.ts --transcript tmp/transcripts/VIDEOID.json
 *   npx tsx src/scripts/generate-script-llm.ts --transcript path/to.json --video-id VIDEOID
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";

import {generateVideoScriptJsonWithRetry} from "./lib/llm-client";
import {buildScriptGenerationPrompt} from "./lib/script-prompt";
import {parseTranscriptSegmentsJson} from "./lib/transcribe-helper";
import {polishVideoScript} from "./lib/narration-polish";
import {resolveSceneImageUrl} from "./lib/image-suggestion";
import {finalizeVideoMetadata} from "./lib/video-metadata-gen";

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

function transcriptPathToVideoId(transcriptPath: string): string {
	const base = path.basename(transcriptPath, path.extname(transcriptPath));
	return base || "unknown";
}

async function main(): Promise<void> {
	const transcriptArg = readArgFlag("--transcript")?.trim();
	if (!transcriptArg) {
		throw new Error(
			'--transcript で文字起こし JSON のパスを指定してください（例: tmp/transcripts/xxxx.json）',
		);
	}

	const projectRoot = path.resolve(__dirname, "..", "..");
	const transcriptPath = path.isAbsolute(transcriptArg)
		? transcriptArg
		: path.resolve(projectRoot, transcriptArg);

	if (!fs.existsSync(transcriptPath)) {
		throw new Error(`ファイルがありません: ${transcriptPath}`);
	}

	const videoIdFlag = readArgFlag("--video-id")?.trim();
	const videoId = videoIdFlag || transcriptPathToVideoId(transcriptPath);

	const raw: unknown = JSON.parse(fs.readFileSync(transcriptPath, "utf8"));
	const segs = parseTranscriptSegmentsJson(raw);
	const transcriptText = segs
		.map((s) => s.text.trim())
		.filter(Boolean)
		.join("\n");

	if (!transcriptText) {
		throw new Error("書き起こし本文が空です（segments の text を確認）");
	}

	const prompt = buildScriptGenerationPrompt(transcriptText);

	let scriptJson = await generateVideoScriptJsonWithRetry({prompt});

	scriptJson = polishVideoScript(scriptJson);
	scriptJson = {
		...scriptJson,
		scenes: scriptJson.scenes.map((sc) => ({
			...sc,
			imageUrl: resolveSceneImageUrl(sc.imageUrl),
		})),
	};
	scriptJson = finalizeVideoMetadata(scriptJson);

	const outDir = path.join(projectRoot, "tmp", "scripts");
	fs.mkdirSync(outDir, {recursive: true});
	const outPath = path.join(outDir, `${videoId}.json`);

	fs.writeFileSync(outPath, JSON.stringify(scriptJson, null, 2), "utf8");
	console.log(`[スクリプト生成] 保存 → ${outPath}`);
	if (scriptJson.metadata) {
		console.log(
			`[スクリプト生成] メタ: SEO「${scriptJson.metadata.seoTitle}」 / サムネ「${scriptJson.metadata.thumbnailText}」`,
		);
	}
}

main().catch((err) => {
	const message = err instanceof Error ? err.message : String(err);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
});
