/**
 * 字幕 karaoke 用の単語（単位）分割とフレーム同期。
 * 負荷制限: 単位数が多いときは呼び出し側でフル表示にフォールバック。
 */

export const KARAOKE_MAX_UNITS = 40;

/** 表示用マーカーを除去して分割対象の平文へ */
export function stripRichMarkersForKaraoke(s: string): string {
	return s
		.replace(/\*\*(.+?)\*\*/gs, "$1")
		.replace(/==(.+?)==/gs, "$1")
		.replace(/!!(.+?)!!/gs, "$1")
		.replace(/__(.+?)__/gs, "$1");
}

/**
 * 日本語向け: Intl.Segmenter（word）が使えれば単語、それ以外は 1 文字単位。
 */
export function splitKaraokeUnits(plain: string): string[] {
	const t = plain.replace(/\s+/g, " ").trim();
	if (!t) {
		return [];
	}

	const Seg = (
		globalThis as unknown as {
			Intl?: {Segmenter?: new (loc: string, opt: {granularity: string}) => {segment: (s: string) => Iterable<{segment: string}>}};
		}
	).Intl?.Segmenter;
	if (typeof Seg === "function") {
		try {
			const seg = new Seg("ja-JP", {granularity: "word"});
			const parts: string[] = [];
			for (const x of seg.segment(t) as Iterable<{segment: string; isWordLike?: boolean}>) {
				if (x.segment.trim()) {
					parts.push(x.segment);
				}
			}
			if (parts.length > 0) {
				return parts;
			}
		} catch {
			// fall through
		}
	}

	return [...t];
}

/** アクティブ区間内で、先頭から累積で見せる単語数（0〜units.length） */
export function karaokeCumulativeWordCount(
	frame: number,
	startF: number,
	endF: number,
	unitCount: number,
): number {
	if (unitCount <= 0 || frame < startF) {
		return 0;
	}
	if (frame >= endF) {
		return unitCount;
	}
	const span = Math.max(1, endF - startF);
	const progress = (frame - startF + 1) / span;
	const n = Math.ceil(progress * unitCount);
	return Math.min(unitCount, Math.max(0, n));
}
