/**
 * 既存 mp3 から Whisper で字幕 JSON を生成。
 * Usage:
 *   npx tsx src/scripts/generate-captions.ts --id p01 [--data src/data/products.json] [--force]
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";

import {captionCacheAbsolutePath} from "../lib/captionCachePath";
import {audioAbsolutePublicPath} from "../lib/audioPath";
import {findProductById, loadProducts} from "./lib/load-products";
import {transcribeAudioToCaptionCues} from "./lib/whisper-openai";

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
	const projectRoot = path.resolve(__dirname, "..", "..");
	const id = readArgFlag("--id");
	if (!id) {
		throw new Error(
			"使い方: tsx src/scripts/generate-captions.ts --id <productId> [--data path] [--force]",
		);
	}

	const force = process.argv.includes("--force");

	const dataArg = readArgFlag("--data");
	const dataPath = path.resolve(
		dataArg ?? path.join(projectRoot, "src", "data", "products.json"),
	);

	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey) {
		throw new Error("OPENAI_API_KEY が未設定です。");
	}

	const products = loadProducts(dataPath);
	const product = findProductById(products, id);
	if (!product) {
		throw new Error(`id "${id}" がデータに存在しません: ${dataPath}`);
	}

	const audioPath = audioAbsolutePublicPath(projectRoot, product.id);
	if (!fs.existsSync(audioPath)) {
		throw new Error(`音声がありません。先に TTS を実行してください: ${audioPath}`);
	}

	const outJson = captionCacheAbsolutePath(projectRoot, product.id);
	if (fs.existsSync(outJson) && !force) {
		console.log(`既に存在します (--force で上書き): ${outJson}`);
		return;
	}

	const language = process.env.OPENAI_WHISPER_LANGUAGE ?? "ja";
	console.log(`Whisper (${product.id}) language=${language} → ${outJson}`);

	const cues = await transcribeAudioToCaptionCues({
		apiKey,
		audioPath,
		language,
	});

	fs.mkdirSync(path.dirname(outJson), {recursive: true});
	fs.writeFileSync(outJson, JSON.stringify(cues, null, 2), "utf8");
	console.log(`完了: ${cues.length} cues`);
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exitCode = 1;
});
