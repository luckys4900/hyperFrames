/**
 * 動画メタデータの確定（LLM 既出力を尊重し、欠損のみ補完）。
 */
import type {
	VideoScriptMetadata,
	VideoScriptJson,
} from "../../types/videoScript";

const MAX_THUMB = 10;

function clip(s: string, max: number): string {
	const t = s.trim();
	if ([...t].length <= max) {
		return t;
	}
	return [...t].slice(0, max).join("");
}

function defaultDescription(script: VideoScriptJson): string {
	const lines = script.scenes
		.slice(0, 3)
		.map((s) => s.displayText.trim() || s.narration.slice(0, 80))
		.filter(Boolean);
	return lines.join("\n").slice(0, 360) || script.title;
}

function defaultHashtags(title: string): string[] {
	const base = title
		.replace(/[^\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}a-zA-Z0-9\s]/gu, " ")
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 3);
	const tags = [
		"#Shorts",
		"#解説",
		"#YouTube",
		...base.map((w) => `#${w.slice(0, 12)}`),
	];
	return [...new Set(tags)].slice(0, 5);
}

/** LLM またはヒューリスティクスで metadata を埋める */
export function finalizeVideoMetadata(script: VideoScriptJson): VideoScriptJson {
	const m: Partial<VideoScriptMetadata> = script.metadata ?? {};
	const seoTitle = (m.seoTitle ?? script.title).trim() || script.title;

	const description =
		(m.description ?? "").trim() || defaultDescription(script);

	let hashtags = Array.isArray(m.hashtags)
		? m.hashtags
				.map((h) => {
					const s = String(h).trim();
					if (!s) {
						return "";
					}
					return s.startsWith("#") ? s : `#${s}`;
				})
				.filter(Boolean)
		: [];
	if (hashtags.length < 3) {
		hashtags = defaultHashtags(script.title);
	}
	hashtags = hashtags.slice(0, 8);

	let thumbnailText = (m.thumbnailText ?? "").trim();
	if (!thumbnailText) {
		thumbnailText = clip(script.title, MAX_THUMB);
	} else {
		thumbnailText = clip(thumbnailText, MAX_THUMB);
	}

	const full: VideoScriptMetadata = {
		seoTitle,
		description,
		hashtags,
		thumbnailText,
	};

	return {...script, metadata: full};
}
