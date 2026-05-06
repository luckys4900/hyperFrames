/**
 * SNS 投稿用コピーを Chat Completions で生成（X / TikTok 想定・日本語）。
 */
import type {Product} from "../../types/product";

export type PublishCopyPack = {
	captions: string[];
	hashtags: string[];
};

const SYSTEM =
	"You output only valid compact JSON matching the user's schema. No markdown.";

export type FetchPublishCopyOptions = {
	apiKey: string;
	product: Pick<Product, "id" | "title" | "description" | "price">;
	model?: string;
	maxRetries?: number;
};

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

function coercePack(data: unknown): PublishCopyPack {
	if (typeof data !== "object" || data === null) {
		throw new Error("JSON がオブジェクトではありません");
	}
	const obj = data as Record<string, unknown>;
	const captionsRaw = obj.captions;
	const hashtagsRaw = obj.hashtags;
	if (!Array.isArray(captionsRaw) || captionsRaw.length < 3) {
		throw new Error("captions は3要素の string[] が必要です");
	}
	const captions = captionsRaw.slice(0, 5).map((c) => String(c ?? "").trim());
	if (!captions[0] || !captions[1] || !captions[2]) {
		throw new Error("投稿文パターンが空です（3本分必須）");
	}

	if (!Array.isArray(hashtagsRaw)) {
		throw new Error("hashtags は string[] が必要です");
	}
	const hashtags = hashtagsRaw
		.map((h) => String(h ?? "").trim())
		.filter(Boolean)
		.map((h) => (h.startsWith("#") ? h : `#${h.replace(/^#+/, "")}`));

	return {captions: captions.slice(0, 3), hashtags};
}

export async function fetchPublishCopyFromOpenAi(
	opts: FetchPublishCopyOptions,
): Promise<PublishCopyPack> {
	const model = opts.model ?? process.env.OPENAI_SOCIAL_MODEL ?? "gpt-4o-mini";
	const maxRetries = opts.maxRetries ?? 2;
	const p = opts.product;

	const user = `あなたはSNS広告クリエイターです。ショート動画（TikTok/Reels/X）投稿用。

商品:
- ID: ${p.id}
- タイトル: ${p.title}
- 説明: ${p.description}
- 価格表示: ${p.price}

JSON だけ出力。スキーマ:
{
  "captions": ["案1〜140字程度（日本語、絵文字1個まで可）", "案2", "案3"],
  "hashtags": ["タグは英語または日本語でも可だが、そのまま掲載用の配列"]
}

制約:
- captions はちょうど3件
- 誇大・虚偽は避け具体メリット
- hashtags は6〜14個`;

	let lastErr: unknown;
	for (let attempt = 0; attempt <= maxRetries; attempt++) {
		try {
			const response = await fetch("https://api.openai.com/v1/chat/completions", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${opts.apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					model,
					messages: [
						{role: "system", content: SYSTEM},
						{role: "user", content: user},
					],
					temperature: 0.85,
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
			return coercePack(data);
		} catch (e) {
			lastErr = e;
			if (attempt < maxRetries) {
				await sleep(800 * Math.pow(2, attempt));
			}
		}
	}

	throw lastErr instanceof Error
		? lastErr
		: new Error(String(lastErr ?? "公開コピー生成に失敗"));
}
