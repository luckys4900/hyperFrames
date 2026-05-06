/**
 * Phase 1 の書き起こしを Chat で要約し、バッチ用 Product[] JSON を出力する。
 *
 * Usage:
 *   npm run summarize -- --video-id "XXXXXXXXXXX"
 *
 * 入力: tmp/transcripts/{videoId}.json
 * 出力: src/data/summarized/{videoId}.json（Product[]・1 件）
 *
 * バッチ:
 *   npm run batch -- src/data/summarized/{videoId}.json
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";

import type {Product} from "../types/product";
import {assertProductShape} from "./lib/load-products";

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

function sleep(ms: number): Promise<void> {
	return new Promise((r) => setTimeout(r, ms));
}

function parseJsonObject(content: string): unknown {
	let s = content.trim();
	const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
	if (fence) {
		s = fence[1].trim();
	}
	return JSON.parse(s) as unknown;
}

function extractWhisperText(whisper: Record<string, unknown>): string {
	const text = whisper.text;
	if (typeof text === "string" && text.trim()) {
		return text.trim();
	}
	const segments = whisper.segments;
	if (Array.isArray(segments)) {
		const parts: string[] = [];
		for (const seg of segments) {
			if (seg && typeof seg === "object" && "text" in seg) {
				const t = (seg as {text?: unknown}).text;
				if (typeof t === "string" && t.trim()) {
					parts.push(t.trim());
				}
			}
		}
		const joined = parts.join(" ").trim();
		if (joined) {
			return joined;
		}
	}
	return "";
}

type SummaryJson = {
	title: string;
	ttsText: string;
	description: string;
};

function coerceSummary(data: unknown): SummaryJson {
	if (typeof data !== "object" || data === null) {
		throw new Error("要約 JSON がオブジェクトではありません");
	}
	const o = data as Record<string, unknown>;
	const title = String(o.title ?? "").trim();
	const ttsText = String(o.ttsText ?? "").trim();
	const description = String(o.description ?? "").trim();
	if (!title || !ttsText || !description) {
		throw new Error("title / ttsText / description はすべて非空である必要があります");
	}
	return {title, ttsText, description};
}

const SYSTEM =
	"You output only valid compact JSON matching the user's schema. No markdown.";

async function fetchSummaryFromOpenAi(opts: {
	apiKey: string;
	transcript: string;
	model: string;
	maxRetries: number;
}): Promise<SummaryJson> {
	const user = `以下の動画書き起こしを元に、約5分のYouTube解説用スクリプトを作成してください。最新情報を反映し、核心部分を残して要約。出力形式は JSON { title, ttsText, description } のみ（キー名は英語のまま、値は日本語で）。

書き起こし:
---
${opts.transcript}
---

JSON スキーマ（この形のみ）:
{
  "title": "動画タイトル案（日本語）",
  "ttsText": "ナレーション用に読み上げやすい全文（約5分相当。段落区切り可）",
  "description": "YouTube 説明欄向けの短文（要点・補足）"
}`;

	let lastErr: unknown;
	for (let attempt = 0; attempt < opts.maxRetries; attempt++) {
		try {
			const response = await fetch("https://api.openai.com/v1/chat/completions", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${opts.apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					model: opts.model,
					messages: [
						{role: "system", content: SYSTEM},
						{role: "user", content: user},
					],
					temperature: 0.6,
					response_format: {type: "json_object"},
				}),
			});

			if (!response.ok) {
				const t = await response.text();
				throw new Error(`Chat HTTP ${response.status}: ${t.slice(0, 600)}`);
			}

			const body = (await response.json()) as {
				choices?: Array<{message?: {content?: string}}>;
			};
			const raw = body.choices?.[0]?.message?.content;
			if (!raw) {
				throw new Error("Chat 応答が空です");
			}

			const data = parseJsonObject(raw);
			return coerceSummary(data);
		} catch (e) {
			lastErr = e;
			if (attempt < opts.maxRetries - 1) {
				await sleep(800 * Math.pow(2, attempt));
			}
		}
	}

	throw lastErr instanceof Error
		? lastErr
		: new Error(String(lastErr ?? "要約生成に失敗"));
}

function defaultImageUrl(videoId: string): string {
	const fromEnv = process.env.SUMMARY_DEFAULT_IMAGE_URL?.trim();
	if (fromEnv) {
		return fromEnv;
	}
	return `https://picsum.photos/seed/${encodeURIComponent(videoId)}/800/900`;
}

function defaultPrice(): string {
	const p = process.env.SUMMARY_DEFAULT_PRICE?.trim();
	return p && p.length > 0 ? p : "（価格は手動で設定）";
}

async function main(): Promise<void> {
	const videoId = readArgFlag("--video-id")?.trim();
	if (!videoId) {
		throw new Error(
			'--video-id を指定してください（例: --video-id "dQw4w9WgXcQ"）',
		);
	}

	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey) {
		throw new Error("OPENAI_API_KEY が未設定です。");
	}

	const model =
		process.env.OPENAI_SUMMARY_MODEL?.trim() ||
		process.env.OPENAI_SOCIAL_MODEL?.trim() ||
		"gpt-4o-mini";

	const projectRoot = path.resolve(__dirname, "..", "..");
	const transcriptPath = path.join(
		projectRoot,
		"tmp",
		"transcripts",
		`${videoId}.json`,
	);

	if (!fs.existsSync(transcriptPath)) {
		throw new Error(
			`書き起こしが見つかりません: ${transcriptPath}（先に npm run transcribe を実行）`,
		);
	}

	const rawFile: unknown = JSON.parse(
		fs.readFileSync(transcriptPath, "utf8"),
	);
	if (!rawFile || typeof rawFile !== "object") {
		throw new Error("書き起こし JSON の形式が不正です。");
	}
	const whRaw = (rawFile as {whisper?: unknown}).whisper;
	if (!whRaw || typeof whRaw !== "object") {
		throw new Error("書き起こし JSON に whisper がありません。");
	}

	const transcript = extractWhisperText(whRaw as Record<string, unknown>);
	if (!transcript) {
		throw new Error("書き起こしテキストが空です（whisper.text / segments を確認）");
	}

	console.log(`要約生成中…（model=${model}）`);
	const summary = await fetchSummaryFromOpenAi({
		apiKey,
		transcript,
		model,
		maxRetries: 3,
	});

	const product: Product = {
		id: videoId,
		title: summary.title,
		description: summary.description,
		price: defaultPrice(),
		imageUrl: defaultImageUrl(videoId),
		ttsText: summary.ttsText,
	};

	assertProductShape(product);

	const outDir = path.join(projectRoot, "src", "data", "summarized");
	fs.mkdirSync(outDir, {recursive: true});
	const outPath = path.join(outDir, `${videoId}.json`);
	const catalog: Product[] = [product];

	fs.writeFileSync(outPath, JSON.stringify(catalog, null, 2), "utf8");
	console.log(`保存しました → ${outPath}`);
	console.log(`バッチ例: npm run batch -- src/data/summarized/${videoId}.json`);
}

main().catch((err) => {
	const message = err instanceof Error ? err.message : String(err);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
});
