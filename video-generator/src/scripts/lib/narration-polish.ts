/**
 * LLM 出力のナレーションを軽く整形（過剰なリライトはしない）。
 */
import type {VideoScriptJson} from "../../types/videoScript";

const N_MIN = 15;
const N_MAX = 40;

function collapseWhitespace(s: string): string {
	return s
		.replace(/\r\n/g, "\n")
		.replace(/\s+/g, " ")
		.trim();
}

function clampNarrationLength(s: string): string {
	if (s.length <= N_MAX) {
		return s;
	}
	let cut = s.slice(0, N_MAX);
	const lastStop = Math.max(
		cut.lastIndexOf("。"),
		cut.lastIndexOf("、"),
		cut.lastIndexOf("，"),
	);
	if (lastStop >= N_MIN - 1) {
		cut = cut.slice(0, lastStop + 1);
	}
	return cut.length >= N_MIN ? cut : s.slice(0, N_MAX);
}

function padIfTooShort(s: string): string {
	if (s.length >= N_MIN || s.length === 0) {
		return s;
	}
	const pad = "お伝えします。";
	const next = s + pad;
	return next.length <= N_MAX ? next : s;
}

export function polishNarrationLine(line: string): string {
	let t = collapseWhitespace(line);
	t = clampNarrationLength(t);
	t = padIfTooShort(t);
	if (t.length > N_MAX) {
		t = t.slice(0, N_MAX);
	}
	return t;
}

export function polishVideoScript(script: VideoScriptJson): VideoScriptJson {
	return {
		...script,
		scenes: script.scenes.map((sc) => {
			const narration = polishNarrationLine(sc.narration);
			return {
				...sc,
				narration,
				displayText:
					collapseWhitespace(sc.displayText) || narration.slice(0, 60),
			};
		}),
	};
}
