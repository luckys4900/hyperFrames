/**
 * SRT の解析・結合（シーン間ギャップ or acrossfade に合わせてタイムスタンプをずらす）
 */
import * as fs from "node:fs";
import * as path from "node:path";

export type ParsedSrtCue = {
	startSec: number;
	endSec: number;
	text: string;
};

function pad2(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

function parseTimeToSec(t: string): number {
	const m = t.trim().match(/^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/);
	if (!m) {
		throw new Error(`不正な SRT 時刻: ${t}`);
	}
	const hh = Number.parseInt(m[1]!, 10);
	const mm = Number.parseInt(m[2]!, 10);
	const ss = Number.parseInt(m[3]!, 10);
	const ms = Number.parseInt(m[4]!, 10);
	return hh * 3600 + mm * 60 + ss + ms / 1000;
}

export function formatSrtTime(sec: number): string {
	const s = Math.max(0, sec);
	const ms = Math.round(s * 1000);
	const hh = Math.floor(ms / 3600000);
	const mm = Math.floor((ms % 3600000) / 60000);
	const ss = Math.floor((ms % 60000) / 1000);
	const mmm = ms % 1000;
	return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)},${String(mmm).padStart(3, "0")}`;
}

export function parseSrt(content: string): ParsedSrtCue[] {
	const text = content.replace(/\r\n/g, "\n").trim();
	if (!text) {
		return [];
	}
	const blocks = text.split(/\n\n+/);
	const cues: ParsedSrtCue[] = [];

	for (const block of blocks) {
		const lines = block.split("\n").map((l) => l.trimEnd());
		if (lines.length < 2) {
			continue;
		}

		let timeLine = "";
		let timeIdx = 0;
		for (let i = 0; i < lines.length; i++) {
			if (lines[i]!.includes("-->")) {
				timeLine = lines[i]!;
				timeIdx = i;
				break;
			}
		}
		if (!timeLine) {
			continue;
		}

		const tm = timeLine.split(/-->/).map((x) => x.trim());
		if (tm.length < 2) {
			continue;
		}
		const startSec = parseTimeToSec(tm[0]!);
		const endSec = parseTimeToSec(tm[1]!);
		const body = lines.slice(timeIdx + 1).join("\n").trim();
		if (!body) {
			continue;
		}
		cues.push({startSec, endSec, text: body});
	}

	return cues;
}

export function formatSrtDocument(cues: ParsedSrtCue[]): string {
	const parts: string[] = [];
	for (let i = 0; i < cues.length; i++) {
		const c = cues[i]!;
		parts.push(
			String(i + 1),
			`${formatSrtTime(c.startSec)} --> ${formatSrtTime(c.endSec)}`,
			c.text,
			"",
		);
	}
	return parts.join("\n").trimEnd() + "\n";
}

export type MergeSrtOptions = {
	sceneSrtPaths: string[];
	/** 各シーン音声の実長（秒）。ffprobe 等で取得 */
	sceneDurationsSec: number[];
	/** シーン間に挟む無音（秒）。`crossfadeSec` 指定時は無視 */
	gapSec?: number | undefined;
	/**
	 * 音声 acrossfade（秒）。指定時はギャップ加算の代わりにシーン境界を重ねる想定でオフセット。
	 */
	crossfadeSec?: number | undefined;
	outPath: string;
};

export function mergeSceneSrts(opts: MergeSrtOptions): void {
	const {sceneSrtPaths, sceneDurationsSec, outPath} = opts;
	const crossfadeSec = opts.crossfadeSec;
	const gapSec = opts.gapSec ?? 0;

	if (sceneSrtPaths.length === 0) {
		throw new Error("SRT パスがありません");
	}
	if (sceneSrtPaths.length !== sceneDurationsSec.length) {
		throw new Error("sceneSrtPaths と sceneDurationsSec の件数が一致しません");
	}

	let sceneStartOffset = 0;
	const merged: ParsedSrtCue[] = [];

	for (let i = 0; i < sceneSrtPaths.length; i++) {
		const p = sceneSrtPaths[i]!;
		if (!fs.existsSync(p)) {
			throw new Error(`SRT がありません: ${p}`);
		}
		const raw = fs.readFileSync(p, "utf8");
		const cues = parseSrt(raw);
		for (const c of cues) {
			merged.push({
				startSec: c.startSec + sceneStartOffset,
				endSec: c.endSec + sceneStartOffset,
				text: c.text,
			});
		}
		const dur = sceneDurationsSec[i] ?? 0;
		sceneStartOffset += dur;
		const useCross =
			crossfadeSec !== undefined && crossfadeSec > 0 && i < sceneSrtPaths.length - 1;
		if (useCross) {
			sceneStartOffset -= crossfadeSec;
		} else if (i < sceneSrtPaths.length - 1) {
			sceneStartOffset += gapSec;
		}
	}

	fs.mkdirSync(path.dirname(outPath), {recursive: true});
	fs.writeFileSync(outPath, formatSrtDocument(merged), "utf8");
}
