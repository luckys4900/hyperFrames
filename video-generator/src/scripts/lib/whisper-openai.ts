/**
 * OpenAI Whisper (verbose_json + word timestamps when available).
 */
import * as fs from "node:fs";

import type {CaptionCue} from "../../types/captions";

type TranscriptionVerbose = {
	segments?: Array<{start?: number; end?: number; text?: string}>;
	words?: Array<{word?: string; start?: number; end?: number}>;
};

function normalizeCues(data: TranscriptionVerbose): CaptionCue[] {
	const words = data.words?.filter(
		(w) =>
			typeof w.word === "string" &&
			typeof w.start === "number" &&
			typeof w.end === "number",
	);
	if (words && words.length > 0) {
		return words.map((w) => ({
			text: w.word!.trim(),
			startSec: w.start!,
			endSec: Math.max(w.end!, w.start! + 0.02),
		}));
	}

	const segs = data.segments?.filter(
		(s) =>
			typeof s.text === "string" &&
			typeof s.start === "number" &&
			typeof s.end === "number",
	);
	if (segs && segs.length > 0) {
		return segs.map((s) => ({
			text: s.text!.trim(),
			startSec: s.start!,
			endSec: Math.max(s.end!, s.start! + 0.05),
		}));
	}

	return [];
}

export type TranscribeWhisperOptions = {
	apiKey: string;
	audioPath: string;
	model?: string;
	language?: string;
};

/** Whisper `verbose_json`（セグメント付き全文書き起こし用）。 */
export async function transcribeAudioVerboseJson(
	opts: TranscribeWhisperOptions,
): Promise<Record<string, unknown>> {
	const model = opts.model ?? process.env.OPENAI_WHISPER_MODEL ?? "whisper-1";
	const buf = fs.readFileSync(opts.audioPath);
	const blob = new Blob([new Uint8Array(buf)], {type: "audio/mpeg"});

	const form = new FormData();
	form.append("file", blob, "audio.mp3");
	form.append("model", model);
	form.append("response_format", "verbose_json");
	form.append("timestamp_granularities[]", "segment");
	if (opts.language) {
		form.append("language", opts.language);
	}

	const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${opts.apiKey}`,
		},
		body: form,
	});

	if (!response.ok) {
		const detail = await response.text();
		throw new Error(
			`Whisper 失敗 HTTP ${response.status}: ${detail.slice(0, 800)}`,
		);
	}

	const data: unknown = await response.json();
	if (!data || typeof data !== "object") {
		throw new Error("Whisper が不正な JSON を返しました。");
	}
	return data as Record<string, unknown>;
}

export async function transcribeAudioToCaptionCues(
	opts: TranscribeWhisperOptions,
): Promise<CaptionCue[]> {
	const model = opts.model ?? process.env.OPENAI_WHISPER_MODEL ?? "whisper-1";
	const buf = fs.readFileSync(opts.audioPath);
	const blob = new Blob([new Uint8Array(buf)], {type: "audio/mpeg"});

	const form = new FormData();
	form.append("file", blob, "narration.mp3");
	form.append("model", model);
	form.append("response_format", "verbose_json");
	form.append("timestamp_granularities[]", "word");
	form.append("timestamp_granularities[]", "segment");
	if (opts.language) {
		form.append("language", opts.language);
	}

	const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${opts.apiKey}`,
		},
		body: form,
	});

	if (!response.ok) {
		const detail = await response.text();
		throw new Error(
			`Whisper 失敗 HTTP ${response.status}: ${detail.slice(0, 800)}`,
		);
	}

	const data = (await response.json()) as TranscriptionVerbose;
	return normalizeCues(data);
}
