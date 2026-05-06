import React, {useMemo} from "react";
import {AbsoluteFill, Img, interpolate, useCurrentFrame} from "remotion";

export type ContentSceneProps = {
	title: string;
	body: string;
	imageUrl: string;
	opacity: number;
	offsetY: number;
	sceneStartFrame: number;
	typingStartFrame: number;
	fps: number;
	/** 複数レイヤー時の重ね順（大きいほど手前） */
	layerIndex?: number | undefined;
};

const KEN_BURNS_SEC = 10;
const CHARS_PER_FRAME = 0.42;

type TextSeg = {bold: boolean; text: string};

function parseBodySegments(input: string): TextSeg[] {
	const segments: TextSeg[] = [];
	const parts = input.split(/(\*\*[^*]+\*\*)/g);
	for (const p of parts) {
		if (!p) {
			continue;
		}
		if (p.startsWith("**") && p.endsWith("**") && p.length >= 4) {
			segments.push({bold: true, text: p.slice(2, -2)});
		} else {
			segments.push({bold: false, text: p});
		}
	}
	if (segments.length === 0) {
		segments.push({bold: false, text: input});
	}
	return segments;
}

function typedTextNodes(
	segs: TextSeg[],
	visibleChars: number,
	baseKey: string,
): React.ReactNode[] {
	const out: React.ReactNode[] = [];
	let budget = Math.max(0, visibleChars);

	for (let i = 0; i < segs.length; i++) {
		const seg = segs[i]!;
		const take = Math.min(seg.text.length, budget);
		budget -= take;
		const piece = seg.text.slice(0, take);
		if (!piece) {
			continue;
		}
		const key = `${baseKey}-${String(i)}-${seg.bold ? "b" : "n"}`;
		if (seg.bold) {
			out.push(
				<span
					key={key}
					className="inline-block origin-center font-semibold text-amber-400"
					style={{
						transform:
							take >= seg.text.length && seg.text.length > 0
								? "scale(1.06)"
								: "scale(1)",
					}}
				>
					{piece}
				</span>,
			);
		} else {
			out.push(<span key={key}>{piece}</span>);
		}
		if (budget <= 0) {
			break;
		}
	}
	return out;
}

/** メイン: 左イメージ（Ken Burns） / 右テキスト（タイピング + キーワード **x**） */
export const ContentScene = ({
	title,
	body,
	imageUrl,
	opacity,
	offsetY,
	sceneStartFrame,
	typingStartFrame,
	fps,
	layerIndex = 0,
}: ContentSceneProps) => {
	const frame = useCurrentFrame();
	const hasImage = Boolean(imageUrl?.trim());

	const totalChars = useMemo(
		() => parseBodySegments(body).reduce((n, s) => n + s.text.length, 0),
		[body],
	);

	const localKen = Math.max(0, frame - sceneStartFrame);
	const kbDur = KEN_BURNS_SEC * fps;
	const kbT = Math.min(1, kbDur > 0 ? localKen / kbDur : 1);
	const scale = interpolate(kbT, [0, 1], [1, 1.15], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const panPct = interpolate(kbT, [0, 1], [-2.8, 2.8], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	const imgFade = interpolate(
		frame,
		[sceneStartFrame, sceneStartFrame + 12],
		[0, 1],
		{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
	);

	const typingLocal = Math.max(0, frame - typingStartFrame);
	const visibleChars = Math.floor(typingLocal * CHARS_PER_FRAME);

	const lines = body.split(/\n/);
	let remaining = visibleChars;
	const lineBlocks: React.ReactNode[] = [];
	for (let li = 0; li < lines.length; li++) {
		const raw = lines[li] ?? "";
		const lineSegs = parseBodySegments(raw.length ? raw : "");
		const lineLen = lineSegs.reduce((n, s) => n + s.text.length, 0);
		const take = Math.min(lineLen, remaining);
		lineBlocks.push(
			<span key={`ln-${String(li)}`} className="block min-h-[1.35em]">
				{typedTextNodes(lineSegs, take, `L${String(li)}`)}
			</span>,
		);
		remaining -= take;
		if (remaining <= 0) {
			break;
		}
	}

	const showTitle = interpolate(
		frame,
		[sceneStartFrame, sceneStartFrame + 14],
		[0, 1],
		{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
	);

	const titleSlide = interpolate(
		frame,
		[sceneStartFrame, sceneStartFrame + 18],
		[14, 0],
		{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
	);

	return (
		<AbsoluteFill
			className="flex flex-row bg-gradient-to-br from-neutral-950 via-neutral-900 to-black text-white"
			style={{
				opacity,
				transform: `translateY(${offsetY}px)`,
				zIndex: 5 + layerIndex,
			}}
		>
			<div className="relative z-[6] flex w-[56%] items-center justify-center p-10 pr-6">
				<div className="relative aspect-video w-full overflow-hidden rounded-2xl shadow-2xl ring-1 ring-white/15">
					{hasImage ? (
						<div
							className="h-full w-full overflow-hidden"
							style={{
								opacity: imgFade,
							}}
						>
							<Img
								src={imageUrl}
								className="h-full w-full object-cover"
								alt=""
								style={{
									transform: `translateX(${String(panPct)}%) scale(${String(scale)})`,
									transformOrigin: "50% 45%",
								}}
							/>
						</div>
					) : (
						<div
							className="h-full w-full"
							style={{
								opacity: imgFade,
								background:
									"linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #0f172a 100%)",
							}}
						/>
					)}
					<div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-black/65 via-transparent to-black/25" />
				</div>
			</div>
			<div className="relative z-[6] flex w-[44%] flex-col justify-center gap-5 pr-14 pl-4">
				<h2
					className="text-4xl font-bold leading-snug text-white/95"
					style={{
						opacity: showTitle,
						transform: `translateY(${String(titleSlide)}px)`,
					}}
				>
					{title}
				</h2>
				<div className="text-2xl leading-relaxed text-zinc-100">
					<div className="flex flex-col gap-2">{lineBlocks}</div>
					{visibleChars < totalChars && visibleChars > 0 ? (
						<span className="ml-0.5 inline-block h-6 w-0.5 animate-pulse bg-amber-200/80" />
					) : null}
				</div>
			</div>
		</AbsoluteFill>
	);
};
