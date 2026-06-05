import type {CaptionCue} from "../../types/captions";

const DEFAULT_MIN_DURATION_SEC = 1.2;
const DEFAULT_MAX_DURATION_SEC = 3.2;
const DEFAULT_TARGET_CHARS = 18;
const MIN_CHARS_PER_CUE = 14;
const MAX_CHARS_PER_CUE = 22;
const SENTENCE_BOUNDARY_PATTERN =
	/([^\u3002\uff01\uff1f!?\n]+[\u3002\uff01\uff1f!?]?)/g;

export type PseudoCaptionOptions = {
	minDurationSec?: number;
	maxDurationSec?: number;
	targetCharsPerCue?: number;
};

function normalizeText(text: string): string {
	return text
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean)
		.join("\n");
}

function splitJapaneseSentences(text: string): string[] {
	const normalized = normalizeText(text);
	if (!normalized) {
		return [];
	}

	return normalized
		.split("\n")
		.flatMap((line) => line.match(SENTENCE_BOUNDARY_PATTERN) ?? [line])
		.map((part) => part.trim())
		.filter((part) => part.length > 0);
}

function splitLongSentence(sentence: string, targetChars: number): string[] {
	if (sentence.length <= MAX_CHARS_PER_CUE) {
		return [sentence];
	}

	const chunks: string[] = [];
	let remaining = sentence;
	while (remaining.length > 0) {
		if (remaining.length <= MAX_CHARS_PER_CUE) {
			chunks.push(remaining);
			break;
		}

		let take = Math.min(targetChars, remaining.length);
		if (
			remaining.length - take > 0 &&
			remaining.length - take < MIN_CHARS_PER_CUE
		) {
			take = Math.max(MIN_CHARS_PER_CUE, remaining.length - MIN_CHARS_PER_CUE);
		}

		chunks.push(remaining.slice(0, take));
		remaining = remaining.slice(take);
	}

	return chunks;
}

function durationForText(text: string, opts: Required<PseudoCaptionOptions>): number {
	const estimated = Math.max(
		opts.minDurationSec,
		(text.length / opts.targetCharsPerCue) * 1.55,
	);
	return Math.min(opts.maxDurationSec, estimated);
}

export function generatePseudoCaptionCues(
	text: string,
	options: PseudoCaptionOptions = {},
): CaptionCue[] {
	const opts: Required<PseudoCaptionOptions> = {
		minDurationSec: options.minDurationSec ?? DEFAULT_MIN_DURATION_SEC,
		maxDurationSec: options.maxDurationSec ?? DEFAULT_MAX_DURATION_SEC,
		targetCharsPerCue: options.targetCharsPerCue ?? DEFAULT_TARGET_CHARS,
	};

	const targetChars = Math.max(
		MIN_CHARS_PER_CUE,
		Math.min(MAX_CHARS_PER_CUE, Math.round(opts.targetCharsPerCue)),
	);

	const chunks = splitJapaneseSentences(text).flatMap((sentence) =>
		splitLongSentence(sentence, targetChars),
	);

	let cursorSec = 0;
	return chunks.map((chunk) => {
		const durationSec = durationForText(chunk, opts);
		const cue: CaptionCue = {
			text: chunk,
			startSec: Number(cursorSec.toFixed(3)),
			endSec: Number((cursorSec + durationSec).toFixed(3)),
		};
		cursorSec += durationSec;
		return cue;
	});
}
