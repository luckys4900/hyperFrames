/**
 * LLM が返した画像指示（URL / キーワード / gradient:色）を表示用 URL に正規化。
 */

function slugForSeed(keyword: string): string {
	const s = keyword
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/gi, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48);
	return s || "scene";
}

/**
 * - 既に `http(s)` → そのまま
 * - `gradient:色` → picsum 固定 seed（背景は別途テーマ側で扱う前提のプレースホルダ画像）
 * - それ以外 → キーワードを seed にした Picsum（既定）
 *
 * `IMAGE_SUGGESTION_STYLE=unsplash` のとき従来形式の source.unsplash にフォールバック（非推奨・到達性は環境依存）
 */
export function resolveSceneImageUrl(raw: string): string {
	const t = raw.trim();
	if (!t) {
		return "";
	}
	if (/^https?:\/\//i.test(t)) {
		try {
			const u = new URL(t);
			if (u.hostname === "example.com" || u.hostname === "www.example.com") {
				const pathPart = u.pathname.replace(/^\//, "") || "placeholder";
				const seed = slugForSeed(pathPart);
				return `https://picsum.photos/seed/${seed}/1280/720`;
			}
			return t;
		} catch {
			return "";
		}
	}

	if (/^gradient\s*:/i.test(t)) {
		const rest = t.replace(/^gradient\s*:\s*/i, "").trim() || "slate";
		const seed = slugForSeed(`gradient-${rest}`);
		return `https://picsum.photos/seed/${seed}/1280/720`;
	}

	const style = (process.env.IMAGE_SUGGESTION_STYLE ?? "picsum")
		.trim()
		.toLowerCase();
	const q = encodeURIComponent(t.replace(/\s+/g, " ").trim());

	if (style === "unsplash") {
		return `https://source.unsplash.com/1280x720/?${q}`;
	}

	const seed = slugForSeed(t);
	return `https://picsum.photos/seed/${seed}/1280/720`;
}
