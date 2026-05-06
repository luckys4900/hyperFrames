/** YouTube URL から動画 ID（11 文字）を取り出す */

export function extractYouTubeVideoId(input: string): string | null {
	const trimmed = input.trim();
	if (!trimmed) {
		return null;
	}
	try {
		const u = new URL(trimmed);
		const host = u.hostname.replace(/^www\./, "");
		if (host === "youtu.be") {
			const id = u.pathname.split("/").filter(Boolean)[0];
			if (id && /^[\w-]{11}$/.test(id)) {
				return id;
			}
		}
		if (host === "youtube.com" || host.endsWith(".youtube.com")) {
			const v = u.searchParams.get("v");
			if (v && /^[\w-]{11}$/.test(v)) {
				return v;
			}
			const parts = u.pathname.split("/").filter(Boolean);
			if (parts.length >= 2) {
				const head = parts[0]!.toLowerCase();
				if (
					head === "shorts" ||
					head === "embed" ||
					head === "live" ||
					head === "v"
				) {
					const id = parts[1];
					if (id && /^[\w-]{11}$/.test(id)) {
						return id;
					}
				}
			}
		}
	} catch {
		return null;
	}
	return null;
}
