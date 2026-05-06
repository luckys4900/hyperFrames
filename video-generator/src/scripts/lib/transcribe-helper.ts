/**
 * faster-whisper 等のセグメント JSON → Remotion CaptionCue[]
 */
import type {CaptionCue} from "../../types/captions";

export type FwSegment = {
	start: number;
	end: number;
	text: string;
};

export type FwTranscriptFile = {
	segments: FwSegment[];
	language?: string | undefined;
};

function isFwSegment(x: unknown): x is FwSegment {
	if (!x || typeof x !== "object") {
		return false;
	}
	const o = x as Record<string, unknown>;
	return (
		typeof o.start === "number" &&
		typeof o.end === "number" &&
		typeof o.text === "string"
	);
}

/** `{ segments: [...] }` またはセグメント配列のみを受理 */
export function parseTranscriptSegmentsJson(data: unknown): FwSegment[] {
	if (Array.isArray(data)) {
		return data.filter(isFwSegment);
	}
	if (data && typeof data === "object" && "segments" in data) {
		const segs = (data as FwTranscriptFile).segments;
		if (Array.isArray(segs)) {
			return segs.filter(isFwSegment);
		}
	}
	throw new Error(
		"文字起こし JSON は { segments: [...] } またはセグメントの配列である必要があります。",
	);
}

export function segmentsToCaptionCues(segments: FwSegment[]): CaptionCue[] {
	return segments.map((s) => {
		const text = s.text.trim();
		const startSec = Math.max(0, s.start);
		const endSec = Math.max(startSec + 0.05, s.end);
		return {text, startSec, endSec};
	});
}

export function transcriptJsonToCaptionCues(data: unknown): CaptionCue[] {
	return segmentsToCaptionCues(parseTranscriptSegmentsJson(data));
}
