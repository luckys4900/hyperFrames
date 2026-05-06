import {AbsoluteFill, interpolate, useCurrentFrame} from "remotion";

type TitleSceneProps = {
	title: string;
	opacity: number;
	offsetY: number;
};

const TITLE_CARD_END = 90;

/** 冒頭のフルスクリーンタイトル（下からスライド + フェードイン） */
export const TitleScene = ({title, opacity, offsetY}: TitleSceneProps) => {
	const frame = useCurrentFrame();

	const enterY =
		frame < TITLE_CARD_END
			? interpolate(frame, [0, 30], [44, 0], {
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				})
			: 0;

	const enterOpacity =
		frame < TITLE_CARD_END
			? interpolate(frame, [0, 24], [0, 1], {
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				})
			: 1;

	return (
		<AbsoluteFill
			className="z-10 flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950"
			style={{opacity}}
		>
			<h1
				className="max-w-[85%] text-center text-6xl font-extrabold leading-tight tracking-tight text-white drop-shadow-lg"
				style={{
					opacity: enterOpacity,
					transform: `translateY(${String(enterY + offsetY)}px)`,
				}}
			>
				{title}
			</h1>
		</AbsoluteFill>
	);
};
