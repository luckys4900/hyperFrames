import {interpolate, useCurrentFrame} from "remotion";
import type {ReactNode} from "react";

import type {CaptionCue} from "../types/captions";
import {
	KARAOKE_MAX_UNITS,
	karaokeCumulativeWordCount,
	splitKaraokeUnits,
	stripRichMarkersForKaraoke,
} from "../lib/karaoke-timing";

type SubtitleOverlayProps = {
	cues: CaptionCue[];
	narrationStartFrame: number;
	fps: number;
};

type CueFrameBounds = {
	cue: CaptionCue;
	startF: number;
	endF: number;
	index: number;
};

function buildBounds(
	cues: CaptionCue[],
	narrationStartFrame: number,
	fps: number,
): CueFrameBounds[] {
	return cues.map((cue, index) => {
		const startF =
			narrationStartFrame + Math.max(0, Math.round(cue.startSec * fps));
		const endF =
			narrationStartFrame +
			Math.max(startF + 1, Math.round(cue.endSec * fps));
		return {cue, startF, endF, index};
	});
}

function nextSpecialIndex(s: string): number {
	const tries = ["**", "==", "!!", "__"];
	let best = -1;
	for (const t of tries) {
		const i = s.indexOf(t);
		if (i >= 0 && (best < 0 || i < best)) {
			best = i;
		}
	}
	return best;
}

/** `**` / `==` / `!!` / `__` をパースして React ノードに（ネストなし） */
function parseCaptionRichText(text: string, baseKey: string): ReactNode[] {
	const nodes: ReactNode[] = [];
	let rest = text;
	let i = 0;
	while (rest.length > 0) {
		const mStar = rest.match(/^\*\*(.+?)\*\*/s);
		const mEq = rest.match(/^==(.+?)==/s);
		const mBang = rest.match(/^!!(.+?)!!/s);
		const mUl = rest.match(/^__(.+?)__/s);
		if (mStar) {
			nodes.push(
				<span
					key={`${baseKey}-b-${String(i++)}`}
					className="text-[2.5rem] text-amber-400"
				>
					{mStar[1]}
				</span>,
			);
			rest = rest.slice(mStar[0]!.length);
			continue;
		}
		if (mEq) {
			nodes.push(
				<span
					key={`${baseKey}-eq-${String(i++)}`}
					className="rounded-md bg-amber-500/30 px-1.5 py-0.5 text-[2.5rem] text-amber-100"
				>
					{mEq[1]}
				</span>,
			);
			rest = rest.slice(mEq[0]!.length);
			continue;
		}
		if (mBang) {
			nodes.push(
				<span
					key={`${baseKey}-bang-${String(i++)}`}
					className="inline-block origin-center scale-110 text-[2.5rem] text-red-400"
				>
					{mBang[1]}
				</span>,
			);
			rest = rest.slice(mBang[0]!.length);
			continue;
		}
		if (mUl) {
			nodes.push(
				<span
					key={`${baseKey}-ul-${String(i++)}`}
					className="text-[2.5rem] underline decoration-2 decoration-amber-200 underline-offset-4"
				>
					{mUl[1]}
				</span>,
			);
			rest = rest.slice(mUl[0]!.length);
			continue;
		}

		const nx = nextSpecialIndex(rest);
		if (nx <= 0 || nx === -1) {
			const chunk = nx === -1 ? rest : rest.slice(0, nx);
			if (chunk) {
				nodes.push(
					<span key={`${baseKey}-t-${String(i++)}`}>{chunk}</span>,
				);
			}
			rest = nx === -1 ? "" : rest.slice(nx);
		} else {
			nodes.push(
				<span key={`${baseKey}-t-${String(i++)}`}>{rest.slice(0, nx)}</span>,
			);
			rest = rest.slice(nx);
		}
	}
	return nodes;
}

function hasAnyRichMarker(text: string): boolean {
	return (
		/\*\*.+?\*\*/s.test(text) ||
		/==.+?==/s.test(text) ||
		/!!.+?!!/s.test(text) ||
		/__.+?__/s.test(text)
	);
}

function positionOuterClass(
	position: CaptionCue["position"],
): string {
	const p = position ?? "bottom";
	if (p === "center") {
		return "pointer-events-none absolute inset-x-0 top-0 bottom-0 z-20 flex items-center justify-center px-8";
	}
	if (p === "top") {
		return "pointer-events-none absolute inset-x-0 top-0 bottom-0 z-20 flex items-end justify-center px-8 pb-[42vh]";
	}
	return "pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-8 pb-10";
}

function baseTextSizeClass(position: CaptionCue["position"]): string {
	return position === "center" ? "text-[2.5rem]" : "text-[2rem]";
}

/**
 * 横型用テロップ。各フレームで表示する cue は最大 1 つ。
 * 長い cue は平文かつリッチマーク無しのとき karaoke 累積表示。
 */
export const SubtitleOverlay = ({
	cues,
	narrationStartFrame,
	fps,
}: SubtitleOverlayProps) => {
	const frame = useCurrentFrame();

	if (cues.length === 0) {
		return null;
	}

	const bounds = buildBounds(cues, narrationStartFrame, fps);

	let chosen: CueFrameBounds | undefined;
	let mode: "active" | "fadeIn" | "fadeOut" | undefined;

	for (const b of bounds) {
		if (frame >= b.startF && frame < b.endF) {
			chosen = b;
			mode = "active";
			break;
		}
	}

	if (!chosen) {
		for (const b of bounds) {
			if (frame >= b.startF - 3 && frame < b.startF) {
				chosen = b;
				mode = "fadeIn";
				break;
			}
		}
	}

	if (!chosen) {
		for (const b of bounds) {
			if (frame >= b.endF && frame < b.endF + 5) {
				chosen = b;
				mode = "fadeOut";
				break;
			}
		}
	}

	if (!chosen || !mode) {
		return null;
	}

	const {cue, startF, endF} = chosen;
	const pos = cue.position;

	const pop =
		mode === "active"
			? interpolate(frame, [startF, startF + 8], [1.1, 1.02], {
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				})
			: 1.02;

	let opacity = 0;
	if (mode === "active") {
		opacity = 1;
	} else if (mode === "fadeIn") {
		opacity = interpolate(
			frame,
			[startF - 3, startF],
			[0, 1],
			{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
		);
	} else {
		opacity = interpolate(
			frame,
			[endF, endF + 5],
			[1, 0],
			{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
		);
	}

	if (opacity <= 0) {
		return null;
	}

	const plain = stripRichMarkersForKaraoke(cue.text);
	const units = splitKaraokeUnits(plain);
	const useKaraoke =
		mode === "active" &&
		!hasAnyRichMarker(cue.text) &&
		units.length > 1 &&
		units.length <= KARAOKE_MAX_UNITS;

	let content: ReactNode;
	if (useKaraoke) {
		const nShow = karaokeCumulativeWordCount(
			frame,
			startF,
			endF,
			units.length,
		);
		let acc = "";
		for (let u = 0; u < nShow; u++) {
			acc += units[u] ?? "";
		}
		content = (
			<span
				className={`font-extrabold tracking-wide text-amber-200 ${baseTextSizeClass(pos)}`}
			>
				{acc}
			</span>
		);
	} else {
		content = (
			<span
				className={`font-extrabold leading-snug tracking-wide text-amber-200 ${baseTextSizeClass(pos)}`}
			>
				{parseCaptionRichText(cue.text, `cue-${String(chosen.index)}`)}
			</span>
		);
	}

	return (
		<div className={positionOuterClass(pos)}>
			<div
				className="max-w-[92%] text-center leading-snug"
				style={{
					textShadow:
						"0 2px 10px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,1)",
				}}
			>
				<span
					className="inline-block origin-center px-[0.06em] align-middle font-extrabold tracking-wide"
					style={{
						opacity,
						transform: `scale(${pop})`,
					}}
				>
					{content}
				</span>
			</div>
		</div>
	);
};
