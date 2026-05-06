/**
 * Ollama（優先）と OpenRouter（フォールバック）で LLM テキスト生成。
 */
import type {VideoScriptJson, VideoScriptMetadata} from "../../types/videoScript";

function sleep(ms: number): Promise<void> {
	return new Promise((r) => setTimeout(r, ms));
}

function parseJsonFromLlm(raw: string): unknown {
	let s = raw.trim();
	const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
	if (fence) {
		s = fence[1]!.trim();
	}
	return JSON.parse(s) as unknown;
}

function getOllamaBaseUrl(): string {
	return (
		process.env.OLLAMA_BASE_URL?.trim() || "http://localhost:11434"
	).replace(/\/$/, "");
}

function getOllamaModel(): string {
	return process.env.OLLAMA_MODEL?.trim() || "qwen3:8b";
}

function getOpenRouterModel(): string {
	return (
		process.env.OPENROUTER_MODEL?.trim() || "google/gemma-2-9b-it:free"
	);
}

/** Ollama /api/generate（非ストリーム） */
async function ollamaGenerateRaw(prompt: string): Promise<string> {
	const base = getOllamaBaseUrl();
	const model = getOllamaModel();
	const url = `${base}/api/generate`;

	const res = await fetch(url, {
		method: "POST",
		headers: {"Content-Type": "application/json"},
		body: JSON.stringify({
			model,
			prompt,
			stream: false,
		}),
	});

	if (!res.ok) {
		const t = await res.text();
		throw new Error(`Ollama HTTP ${res.status}: ${t.slice(0, 500)}`);
	}

	const data = (await res.json()) as {response?: string};
	if (typeof data.response !== "string" || !data.response.trim()) {
		throw new Error("Ollama の応答が空です");
	}
	return data.response;
}

async function openRouterGenerateRaw(prompt: string): Promise<string> {
	const key = process.env.OPENROUTER_API_KEY?.trim();
	if (!key) {
		throw new Error("OPENROUTER_API_KEY が未設定です。");
	}

	const model = getOpenRouterModel();
	const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${key}`,
			"Content-Type": "application/json",
			"HTTP-Referer": process.env.OPENROUTER_HTTP_REFERER?.trim() || "http://localhost",
			"X-Title": "video-generator-script",
		},
		body: JSON.stringify({
			model,
			messages: [
				{
					role: "system",
					content:
						"You reply with valid JSON only. No markdown fences. Japanese content when appropriate.",
				},
				{role: "user", content: prompt},
			],
			temperature: 0.55,
			response_format: {type: "json_object"},
		}),
	});

	if (!res.ok) {
		const t = await res.text();
		throw new Error(`OpenRouter HTTP ${res.status}: ${t.slice(0, 600)}`);
	}

	const body = (await res.json()) as {
		choices?: Array<{message?: {content?: string}}>;
	};
	const content = body.choices?.[0]?.message?.content;
	if (typeof content !== "string" || !content.trim()) {
		throw new Error("OpenRouter の応答が空です");
	}
	return content;
}

function isRecord(x: unknown): x is Record<string, unknown> {
	return typeof x === "object" && x !== null;
}

function validateOptionalMetadata(raw: unknown): VideoScriptMetadata | undefined {
	if (raw === undefined || raw === null) {
		return undefined;
	}
	if (!isRecord(raw)) {
		throw new Error("metadata がオブジェクトではありません");
	}
	const seoTitle = String(raw.seoTitle ?? "").trim();
	const description = String(raw.description ?? "").trim();
	const thumb = String(raw.thumbnailText ?? "").trim();
	const tagsRaw = raw.hashtags;
	const tags = Array.isArray(tagsRaw)
		? tagsRaw.map((t) => {
				const s = String(t).trim();
				if (!s) {
					return "";
				}
				return s.startsWith("#") ? s : `#${s}`;
			})
		: [];
	const hashtags = tags.filter(Boolean);
	if (!seoTitle || !description) {
		throw new Error("metadata に seoTitle / description が必要です");
	}
	if (hashtags.length === 0) {
		throw new Error("metadata.hashtags が空です");
	}
	if (!thumb || [...thumb].length > 10) {
		throw new Error("metadata.thumbnailText は 1〜10 文字が必要です");
	}
	return {
		seoTitle,
		description,
		hashtags,
		thumbnailText: [...thumb].slice(0, 10).join(""),
	};
}

export function validateVideoScriptJson(data: unknown): VideoScriptJson {
	if (!isRecord(data)) {
		throw new Error("ルートがオブジェクトではありません");
	}
	const title = String(data.title ?? "").trim();
	if (!title) {
		throw new Error("title が空です");
	}
	const scenesRaw = data.scenes;
	if (!Array.isArray(scenesRaw) || scenesRaw.length === 0) {
		throw new Error("scenes は非空配列である必要があります");
	}
	if (scenesRaw.length !== 7) {
		throw new Error(
			`テンプレートは 7 セクションですが、scenes が ${String(scenesRaw.length)} 件です`,
		);
	}
	const scenes: VideoScriptJson["scenes"] = [];
	for (let i = 0; i < scenesRaw.length; i++) {
		const row = scenesRaw[i];
		if (!isRecord(row)) {
			throw new Error(`scenes[${i}] がオブジェクトではありません`);
		}
		const timestamp = String(row.timestamp ?? "").trim();
		const narration = String(row.narration ?? "").trim();
		const displayText = String(row.displayText ?? "").trim();
		const imageUrl =
			row.imageUrl === undefined || row.imageUrl === null
				? ""
				: String(row.imageUrl);
		if (!timestamp || !narration) {
			throw new Error(`scenes[${i}] の timestamp / narration が不足しています`);
		}
		const nChars = [...narration].length;
		if (nChars < 15 || nChars > 80) {
			// LLM のブレを許容しつつ極端な値は弾く（後処理で 40 字付近に収める想定）
			console.warn(
				`[スクリプト検証] scenes[${i}] narration の長さが目安外です（${String(nChars)} 字）`,
			);
		}
		scenes.push({
			timestamp,
			narration,
			displayText: displayText || narration.slice(0, 80),
			imageUrl,
		});
	}

	const metadata = validateOptionalMetadata(data.metadata);

	const out: VideoScriptJson = {title, scenes};
	if (metadata) {
		out.metadata = metadata;
	}
	return out;
}

export type GenerateScriptOptions = {
	prompt: string;
};

/**
 * スクリプト用プロンプトを投げ、JSON オブジェクトを返す。
 * - LLM_PROVIDER=openrouter のときは OpenRouter のみ。
 * - それ以外は Ollama を試し、失敗時に OpenRouter へフォールバック。
 */
export async function generateVideoScriptJson(
	opts: GenerateScriptOptions,
): Promise<VideoScriptJson> {
	const provider = (process.env.LLM_PROVIDER ?? "ollama").trim().toLowerCase();

	const runOpenRouter = async (label: string): Promise<VideoScriptJson> => {
		console.log(`[スクリプト生成] ${label}OpenRouter で生成中...`);
		const raw = await openRouterGenerateRaw(opts.prompt);
		const parsed = parseJsonFromLlm(raw);
		return validateVideoScriptJson(parsed);
	};

	const runOllama = async (): Promise<VideoScriptJson> => {
		console.log(`[スクリプト生成] Ollama（${getOllamaModel()}）で生成中...`);
		const raw = await ollamaGenerateRaw(opts.prompt);
		const parsed = parseJsonFromLlm(raw);
		return validateVideoScriptJson(parsed);
	};

	if (provider === "openrouter") {
		return runOpenRouter("");
	}

	try {
		return await runOllama();
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		console.warn(
			`[スクリプト生成] Ollama を利用できません: ${msg}`,
		);
		console.warn(
			"  → ヒント: ollama serve を起動し、必要なら ollama pull " +
				getOllamaModel(),
		);

		try {
			return await runOpenRouter("フォールバック: ");
		} catch (e2) {
			const msg2 = e2 instanceof Error ? e2.message : String(e2);
			throw new Error(
				`Ollama も OpenRouter も失敗しました。\n` +
					`  Ollama: ${msg}\n` +
					`  OpenRouter: ${msg2}\n` +
					`  または LLM_PROVIDER=openrouter と OPENROUTER_API_KEY を設定してください。`,
			);
		}
	}
}

/**
 * バリデーション失敗時に 1 回だけ再生成。
 */
export async function generateVideoScriptJsonWithRetry(
	opts: GenerateScriptOptions,
): Promise<VideoScriptJson> {
	try {
		return await generateVideoScriptJson(opts);
	} catch (first) {
		console.warn(
			`[スクリプト生成] 初回が不正／失敗 — 1 回リトライします: ${
				first instanceof Error ? first.message : first
			}`,
		);
		await sleep(600);
		return await generateVideoScriptJson({
			prompt:
				opts.prompt +
				"\n\n【重要】形式エラー。JSON のみ。scenes は必ず7件。metadata は付ける場合は seoTitle・description・hashtags・thumbnailText を揃えるか、metadata キーごと省略可。",
		});
	}
}
