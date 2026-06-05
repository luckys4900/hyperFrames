/**
 * OpenAI TTS で 1 商品分の mp3 を public/audio-cache/{id}.mp3 に保存。
 * Usage:
 *   npx tsx src/scripts/generate-speech.ts --id p01 [--data src/data/products.json]
 */
import "dotenv/config";

import * as path from "node:path";

import {audioAbsolutePublicPath} from "../lib/audioPath";
import {narrationTextForTts} from "../types/product";
import {findProductById, loadProducts} from "./lib/load-products";
import {resolveTtsProvider, synthesizeSpeech} from "./lib/tts-provider";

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
			"使い方: tsx src/scripts/generate-speech.ts --id <productId> [--data path/to.json]",
		);
	}

	const dataArg = readArgFlag("--data");
	const dataPath = path.resolve(
		dataArg ?? path.join(projectRoot, "src", "data", "products.json"),
	);

	const ttsProvider = resolveTtsProvider(readArgFlag("--tts-provider"));
	const apiKey =
		ttsProvider === "voicevox" ? "voicevox" : process.env.OPENAI_API_KEY;
	if (!apiKey) {
		throw new Error("OPENAI_API_KEY が未設定です。");
	}

	const products = loadProducts(dataPath);
	const product = findProductById(products, id);
	if (!product) {
		throw new Error(`id "${id}" がデータに存在しません: ${dataPath}`);
	}

	const text = narrationTextForTts(product);
	const out = audioAbsolutePublicPath(projectRoot, product.id);

	console.log(`TTS (${product.id}): "${text.slice(0, 80)}..." → ${out}`);

	await synthesizeSpeech({
		provider: ttsProvider,
		apiKey,
		text,
		outPath: out,
		projectRoot,
	});
	console.log("完了");
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exitCode = 1;
});
