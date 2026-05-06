import {interpolate} from "remotion";

/** 本編ビジュアルのタイムライン終端までの直前（アウトロ手前）のフレーム数 */
export function outroTailFrames(fps: number): number {
	return Math.max(18, Math.round(0.85 * fps));
}

/**
 * シーン i のクロスフェード不透明度（0〜1）。
 * `timelineStart`〜`timelineEnd` を N 等分し、境界で `crossfadeFrames` のフェード。
 */
export function sceneLayerOpacity(
	frame: number,
	sceneIndex: number,
	sceneCount: number,
	timelineStart: number,
	timelineEnd: number,
	crossfadeFrames: number,
): number {
	if (sceneCount <= 0 || timelineEnd <= timelineStart) {
		return 0;
	}
	const cf = Math.max(
		6,
		Math.min(crossfadeFrames, Math.floor((timelineEnd - timelineStart) / (sceneCount * 2))),
	);
	const L = timelineEnd - timelineStart;

	if (sceneCount === 1) {
		if (frame < timelineStart) {
			return 0;
		}
		if (frame < timelineStart + cf) {
			return interpolate(frame, [timelineStart, timelineStart + cf], [0, 1], {
				extrapolateLeft: "clamp",
				extrapolateRight: "clamp",
			});
		}
		return 1;
	}

	const block = L / sceneCount;
	const s = timelineStart + sceneIndex * block;
	const e = s + block;

	if (frame < s) {
		return 0;
	}
	if (frame < s + cf) {
		return interpolate(frame, [s, s + cf], [0, 1], {
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		});
	}
	if (frame < e - cf) {
		return 1;
	}
	if (frame < e) {
		return interpolate(frame, [e - cf, e], [1, 0], {
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		});
	}
	return 0;
}
