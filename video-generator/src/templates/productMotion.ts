import {interpolate} from "remotion";

import {
	PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
	PRODUCT_VIDEO_FPS,
} from "../compositions/productVideoSpecs";
import type {VoiceoverMeta} from "../types/product";

export type ProductMotionSnapshot = {
	hookTitleOpacity: number;
	hookTitleY: number;
	hookImgOpacity: number;
	hookImgScale: number;
	descOpacity: number;
	descY: number;
	priceOpacity: number;
	priceY: number;
	narrationStart: number;
};

export function fallbackVoiceoverMeta(): VoiceoverMeta {
	return {
		enabled: false,
		delayFrames: Math.round(PRODUCT_VIDEO_FPS * 0.35),
		durationSec: PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES / PRODUCT_VIDEO_FPS,
		totalFrames: PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
	};
}

export function computeProductMotion(
	frame: number,
	fps: number,
	vm: VoiceoverMeta,
): ProductMotionSnapshot {
	const narrationStart = vm.delayFrames;
	const voiceFrames = Math.max(1, Math.ceil(vm.durationSec * fps));

	const hookTitleOpacity = interpolate(frame, [0, 24], [0, 1], {
		extrapolateRight: "clamp",
	});
	const hookTitleY = interpolate(frame, [0, 24], [18, 0], {
		extrapolateRight: "clamp",
	});

	const hookImgOpacity = interpolate(frame, [6, 40], [0, 1], {
		extrapolateRight: "clamp",
	});
	const hookImgScale = interpolate(frame, [6, 40], [0.96, 1], {
		extrapolateRight: "clamp",
	});

	const descStart = narrationStart;
	const descOpacity = interpolate(
		frame,
		[descStart, descStart + 22],
		[0, 1],
		{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
	);
	const descY = interpolate(frame, [descStart, descStart + 22], [20, 0], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	const midVoice = narrationStart + Math.floor(voiceFrames * 0.48);
	const priceOpacity = interpolate(frame, [midVoice, midVoice + 22], [0, 1], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const priceY = interpolate(frame, [midVoice, midVoice + 22], [16, 0], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	return {
		hookTitleOpacity,
		hookTitleY,
		hookImgOpacity,
		hookImgScale,
		descOpacity,
		descY,
		priceOpacity,
		priceY,
		narrationStart,
	};
}
