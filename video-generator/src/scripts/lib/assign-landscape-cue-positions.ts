/**
 * Landscape 用: スクリプトのシーン対応と強調マーカーで `CaptionCue.position` を付与。
 */
import type {CaptionCue} from "../../types/captions";
import type {VideoScriptJson} from "../../types/videoScript";

function sceneMidpointsFromScript(
	script: VideoScriptJson,
	totalStart: number,
	totalEnd: number,
): Array<{sceneIndex: number; start: number; end: number}> {
	const ranges: Array<{sceneIndex: number; len: number}> = [];
	for (let i = 0; i < script.scenes.length; i++) {
		const n = script.scenes[i]!.narration.trim();
		if (!n) {
			continue;
		}
		ranges.push({sceneIndex: i, len: Math.max(1, [...n].length)});
	}
	if (ranges.length === 0) {
		return [];
	}
	const sum = ranges.reduce((a, x) => a + x.len, 0);
	const span = Math.max(0.001, totalEnd - totalStart);
	let t = totalStart;
	const out: Array<{sceneIndex: number; start: number; end: number}> = [];
	for (let j = 0; j < ranges.length; j++) {
		const r = ranges[j]!;
		const share = (r.len / sum) * span;
		const end = j === ranges.length - 1 ? totalEnd : t + share;
		out.push({sceneIndex: r.sceneIndex, start: t, end});
		t = end;
	}
	return out;
}

function findSceneIndexForTime(
	mids: Array<{sceneIndex: number; start: number; end: number}>,
	t: number,
): number | undefined {
	for (const m of mids) {
		if (t >= m.start && t < m.end) {
			return m.sceneIndex;
		}
	}
	const last = mids[mids.length - 1];
	return last?.sceneIndex;
}

/** 強調モード（字幕位置用） */
export function hasLandscapeEmphasisMarkers(text: string): boolean {
	return (
		/==.+?==/.test(text) ||
		/!!.+!!/.test(text) ||
		/\*\*.+?\*\*/.test(text) ||
		/__.+?__/.test(text)
	);
}

/**
 * ナレーション区間全体＝最初・最後の cue 時刻からシーン境界を近似し位置を決定。
 */
export function assignLandscapeCaptionPositions(
	cues: CaptionCue[],
	script: VideoScriptJson,
): CaptionCue[] {
	if (cues.length === 0) {
		return cues;
	}

	const t0 = cues[0]!.startSec;
	const t1 = cues[cues.length - 1]!.endSec;
	const mids = sceneMidpointsFromScript(script, t0, t1);
	const nScenes = script.scenes.length;

	return cues.map((c) => {
		if (hasLandscapeEmphasisMarkers(c.text)) {
			return {...c, position: "top" as const};
		}
		const si =
			mids.length > 0
				? findSceneIndexForTime(mids, c.startSec)
				: undefined;
		if (si !== undefined && si < 2) {
			return {...c, position: "center" as const};
		}
		if (
			si !== undefined &&
			nScenes >= 2 &&
			si >= nScenes - 2
		) {
			return {...c, position: "bottom" as const};
		}
		return {...c, position: "bottom" as const};
	});
}
