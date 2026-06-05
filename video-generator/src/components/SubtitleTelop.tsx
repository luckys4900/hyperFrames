import {interpolate, useCurrentFrame} from "remotion";

import type {CaptionCue} from "../types/captions";

const MIN_LINE_CHARS = 14;
const MAX_LINE_CHARS = 18;
const MAX_SUBTITLE_CHARS = MAX_LINE_CHARS * 2;

type SubtitleTelopProps = {
	cues: CaptionCue[];
	narrationStartFrame: number;
	fps: number;
};

type CueFrameRange = {
	startFrame: number;
	endFrame: number;
};

function cleanSubtitleText(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

function toCharacters(text: string): string[] {
	return Array.from(cleanSubtitleText(text));
}

function getCueFrameRange(
	cue: CaptionCue,
	narrationStartFrame: number,
	fps: number,
): CueFrameRange {
	const startOffset = Math.max(0, Math.round(cue.startSec * fps));
	const endOffset = Math.max(startOffset + 1, Math.round(cue.endSec * fps));

	return {
		startFrame: narrationStartFrame + startOffset,
		endFrame: narrationStartFrame + endOffset,
	};
}

export function getActiveSubtitleCue(
	cues: CaptionCue[],
	frame: number,
	narrationStartFrame: number,
	fps: number,
): CaptionCue | null {
	return (
		cues.find((cue) => {
			const {startFrame, endFrame} = getCueFrameRange(
				cue,
				narrationStartFrame,
				fps,
			);

			return frame >= startFrame && frame < endFrame;
		}) ?? null
	);
}

export function formatSubtitleText(text: string): string {
	const chars = toCharacters(text);

	if (chars.length <= MAX_LINE_CHARS) {
		return chars.join("");
	}

	const clampedChars =
		chars.length > MAX_SUBTITLE_CHARS
			? [...chars.slice(0, MAX_SUBTITLE_CHARS - 1), "…"]
			: chars;
	const splitAt = Math.min(
		MAX_LINE_CHARS,
		Math.max(MIN_LINE_CHARS, Math.ceil(clampedChars.length / 2)),
	);

	return `${clampedChars.slice(0, splitAt).join("")}\n${clampedChars
		.slice(splitAt)
		.join("")}`;
}

export function getSubtitleFontSize(text: string): number {
	const length = toCharacters(text).length;

	if (length <= 10) {
		return 3;
	}

	if (length <= MAX_LINE_CHARS) {
		return 2.75;
	}

	if (length <= 28) {
		return 2.45;
	}

	return 2.15;
}

export const SubtitleTelop = ({
	cues,
	narrationStartFrame,
	fps,
}: SubtitleTelopProps) => {
	const frame = useCurrentFrame();
	const activeCue = getActiveSubtitleCue(cues, frame, narrationStartFrame, fps);

	if (!activeCue) {
		return null;
	}

	const {startFrame, endFrame} = getCueFrameRange(
		activeCue,
		narrationStartFrame,
		fps,
	);
	const text = formatSubtitleText(activeCue.text);
	const fontSize = getSubtitleFontSize(activeCue.text);
	const pop = interpolate(frame, [startFrame, startFrame + 10], [1.16, 1], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const opacity = Math.min(
		interpolate(frame, [startFrame, startFrame + 4], [0, 1], {
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		}),
		interpolate(frame, [endFrame - 6, endFrame], [1, 0], {
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		}),
	);

	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] flex justify-center px-8">
			<div
				className="max-w-[calc(100%-2rem)] whitespace-pre-line break-keep text-center font-bold leading-[1.18] text-amber-100"
				style={{
					fontSize: `${fontSize}rem`,
					opacity,
					textShadow:
						"0 2px 8px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,1)",
					transform: `scale(${pop})`,
				}}
			>
				{text}
			</div>
		</div>
	);
};
