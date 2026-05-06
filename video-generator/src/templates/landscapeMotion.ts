import {interpolate} from "remotion";

import {
	LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
	LANDSCAPE_VIDEO_FPS,
} from "../compositions/landscapeVideoSpecs";
import type {VoiceoverMeta} from "../types/product";

export type LandscapeMotionSnapshot = {
	titleOpacity: number;
	titleY: number;
	contentOpacity: number;
	contentY: number;
	narrationStart: number;
};

export function fallbackLandscapeVoiceoverMeta(): VoiceoverMeta {
	return {
		enabled: false,
		delayFrames: Math.round(LANDSCAPE_VIDEO_FPS * 0.35),
		durationSec: LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES / LANDSCAPE_VIDEO_FPS,
		totalFrames: LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
	};
}

const TITLE_CARD_END = 90;

/** タイトルカード〜本文レイアウトへの簡易モーション（横型用） */
export function computeLandscapeMotion(
	frame: number,
	_fps: number,
	vm: VoiceoverMeta,
): LandscapeMotionSnapshot {
	const narrationStart = vm.delayFrames;

	const titleY =
		frame < TITLE_CARD_END
			? interpolate(frame, [0, 20], [14, 0], {extrapolateRight: "clamp"})
			: 0;

	let titleOpacity = 1;
	if (frame >= TITLE_CARD_END) {
		titleOpacity = interpolate(
			frame,
			[TITLE_CARD_END, TITLE_CARD_END + 24],
			[1, 0],
			{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
		);
	}

	const contentOpacity = interpolate(frame, [54, 96], [0, 1], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	const contentY = interpolate(frame, [54, 88], [18, 0], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	return {
		titleOpacity,
		titleY,
		contentOpacity,
		contentY,
		narrationStart,
	};
}
