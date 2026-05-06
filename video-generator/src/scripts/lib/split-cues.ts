/**
 * ナレーション SRT の cue を短文（目安 5〜10 文字）に細分化し、時間を親区間内で按分。
 */
import * as fs from "node:fs";

import {
	type ParsedSrtCue,
	formatSrtDocument,
	parseSrt,
} from "./merge-srt";

const PRIMARY_BREAK = new Set(["、", "。", "！", "？"]);
const LONG_CHARS = 20;
const HARD_CHUNK = 10;

/** 句読点で分割し、長い块は `/` `・` 空白または文字単位で再分割 */
export function splitJapaneseIntoPhrases(text: string): string[] {
	const t = text.replace(/\r\n/g, "\n").trim();
	if (!t) {
		return [];
	}

	const chunks: string[] = [];
	let buf = "";
	for (let i = 0; i < t.length; i++) {
		const ch = t.charAt(i);
		buf += ch;
		if (PRIMARY_BREAK.has(ch)) {
			const piece = buf.trim();
			if (piece) {
				chunks.push(piece);
			}
			buf = "";
		}
	}
	if (buf.trim()) {
		chunks.push(buf.trim());
	}

	const out: string[] = [];
	for (const c of chunks) {
		if (c.length >= LONG_CHARS) {
			out.push(...splitLongPhrase(c));
		} else {
			out.push(c);
		}
	}
	return out.filter(Boolean);
}

function splitLongPhrase(s: string): string[] {
	const byDelim = s.split(/[/\s・]+/u).filter((x) => x.length > 0);
	if (byDelim.length > 1) {
		return byDelim.flatMap((p) =>
			p.length >= LONG_CHARS ? splitLongPhrase(p) : [p],
		);
	}
	const out: string[] = [];
	for (let i = 0; i < s.length; i += HARD_CHUNK) {
		out.push(s.slice(i, i + HARD_CHUNK));
	}
	return out.length > 0 ? out : [s];
}

const MIN_SUB_CUE_SEC = 0.04;

/**
 * 1 cue を複数に分割し、親の [start,end] 内で文字数比で時間を配分。
 */
export function subdivideCueToPhrases(cue: ParsedSrtCue): ParsedSrtCue[] {
	const parts = splitJapaneseIntoPhrases(cue.text);
	if (parts.length <= 1) {
		return [cue];
	}

	const span = Math.max(MIN_SUB_CUE_SEC, cue.endSec - cue.startSec);
	const weights = parts.map((p) => Math.max(1, [...p].length));
	const sumW = weights.reduce((a, b) => a + b, 0);

	const out: ParsedSrtCue[] = [];
	let t = cue.startSec;
	for (let i = 0; i < parts.length; i++) {
		const w = weights[i]!;
		const share = (w / sumW) * span;
		let end = i === parts.length - 1 ? cue.endSec : t + share;
		if (end <= t) {
			end = t + MIN_SUB_CUE_SEC;
		}
		if (end > cue.endSec) {
			end = cue.endSec;
		}
		out.push({
			startSec: t,
			endSec: end,
			text: parts[i]!,
		});
		t = end;
	}

	const last = out[out.length - 1]!;
	if (last.endSec < cue.endSec) {
		last.endSec = cue.endSec;
	}
	return out;
}

/** マージ済み SRT の各ブロックを細分化 */
export function expandParsedSrtWithPhraseSplits(cues: ParsedSrtCue[]): ParsedSrtCue[] {
	const out: ParsedSrtCue[] = [];
	for (const c of cues) {
		out.push(...subdivideCueToPhrases(c));
	}
	return out;
}

/** 結合済みナレーション SRT を読み、細分化して上書き保存（既存フローは維持） */
export function refineNarrationSrtFileWithPhraseSplits(srtPath: string): void {
	const raw = fs.readFileSync(srtPath, "utf8");
	const parsed = parseSrt(raw);
	if (parsed.length === 0) {
		return;
	}
	const next = expandParsedSrtWithPhraseSplits(parsed);
	fs.writeFileSync(srtPath, formatSrtDocument(next), "utf8");
}
