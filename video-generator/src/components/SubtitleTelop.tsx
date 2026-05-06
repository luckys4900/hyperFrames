import {interpolate, useCurrentFrame} from "remotion";

import type {CaptionCue} from "../types/captions";

type SubtitleTelopProps = {
	cues: CaptionCue[];
	narrationStartFrame: number;
	fps: number;
};

export const SubtitleTelop = ({
	cues,
	narrationStartFrame,
	fps,
}: SubtitleTelopProps) => {
	const frame = useCurrentFrame();

	if (cues.length === 0) {
		return null;
	}

	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-5 pb-36">
			<div
				className="max-w-[96%] text-center font-bold leading-snug text-white"
				style={{
					textShadow:
						"0 2px 8px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,1)",
				}}
			>
				{cues.map((cue, i) => {
					const startF =
						narrationStartFrame + Math.max(0, Math.round(cue.startSec * fps));
					const endF =
						narrationStartFrame + Math.max(startF + 1, Math.round(cue.endSec * fps));
					const active = frame >= startF && frame < endF;
					const pop = active
						? interpolate(frame, [startF, startF + 10], [1.2, 1.08], {
								extrapolateLeft: "clamp",
								extrapolateRight: "clamp",
							})
						: 1;
					const opacity = active
						? 1
						: interpolate(
								frame,
								[startF - 4, startF, endF, endF + 6],
								[0.25, 0.42, 0.42, 0.28],
								{extrapolateLeft: "clamp", extrapolateRight: "clamp"},
							);

					return (
						<span
							key={`cue-${cue.startSec.toFixed(3)}-${i}`}
							className={`inline-block origin-center px-[0.08em] align-middle ${
								active ? "text-amber-200" : "text-zinc-100"
							}`}
							style={{
								opacity,
								transform: `scale(${pop})`,
								fontSize: active ? "2.85rem" : "2.25rem",
							}}
						>
							{cue.text}
						</span>
					);
				})}
			</div>
		</div>
	);
};
