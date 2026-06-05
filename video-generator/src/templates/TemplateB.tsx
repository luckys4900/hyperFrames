/**
 * Template B — ポップ（ネオン・アクセント強め、ティック調）。
 */
import {Img} from "remotion";
import {useCurrentFrame} from "remotion";

import type {TemplateVisualProps} from "./TemplateA";

type TextTypography = {
	fontSize: string;
	lineHeight: number;
	letterSpacing: string;
};

function textLength(text: string): number {
	return Array.from(text.replace(/\s+/g, "").trim()).length;
}

function getTitleTypography(title: string): TextTypography {
	const length = textLength(title);

	if (length <= 12) {
		return {fontSize: "3.65rem", lineHeight: 1.06, letterSpacing: "0"};
	}

	if (length <= 22) {
		return {fontSize: "3.15rem", lineHeight: 1.08, letterSpacing: "0"};
	}

	if (length <= 34) {
		return {fontSize: "2.65rem", lineHeight: 1.1, letterSpacing: "0"};
	}

	return {fontSize: "2.2rem", lineHeight: 1.12, letterSpacing: "0"};
}

function getDescriptionTypography(description: string): TextTypography {
	const length = textLength(description);

	if (length <= 34) {
		return {fontSize: "1.5rem", lineHeight: 1.34, letterSpacing: "0"};
	}

	if (length <= 58) {
		return {fontSize: "1.32rem", lineHeight: 1.3, letterSpacing: "0"};
	}

	if (length <= 88) {
		return {fontSize: "1.16rem", lineHeight: 1.26, letterSpacing: "0"};
	}

	return {fontSize: "1rem", lineHeight: 1.22, letterSpacing: "0"};
}

function getPriceTypography(price: string): TextTypography {
	const length = textLength(price);

	if (length <= 8) {
		return {fontSize: "3.15rem", lineHeight: 1.02, letterSpacing: "0"};
	}

	if (length <= 14) {
		return {fontSize: "2.75rem", lineHeight: 1.04, letterSpacing: "0"};
	}

	if (length <= 22) {
		return {fontSize: "2.25rem", lineHeight: 1.08, letterSpacing: "0"};
	}

	return {fontSize: "1.85rem", lineHeight: 1.1, letterSpacing: "0"};
}

export const TemplateB = ({props, motion}: TemplateVisualProps) => {
	const frame = useCurrentFrame();
	const pulse = 1 + 0.03 * Math.sin(frame / 28);
	const titleTypography = getTitleTypography(props.title);
	const descriptionTypography = getDescriptionTypography(props.description);
	const priceTypography = getPriceTypography(props.price);

	return (
		<>
			<div className="absolute left-0 right-0 top-[calc(2.5rem+env(safe-area-inset-top))] px-8">
				<div
					className="inline-block rounded-full bg-gradient-to-r from-pink-500 via-violet-500 to-cyan-400 px-5 py-2 text-sm font-black uppercase tracking-[0.2em] text-white shadow-lg"
					style={{opacity: motion.hookTitleOpacity, transform: "scale(1.02)"}}
				>
					{props.topLeftBadge ?? "NEW DROP"}
				</div>
			</div>
			{props.bottomRightBadge ? (
				<div className="absolute bottom-52 right-8 z-20 max-w-[44%] rounded-2xl border-2 border-cyan-300/75 bg-fuchsia-950/65 px-4 py-3 text-right text-lg font-black leading-tight text-cyan-100 shadow-[0_0_26px_rgba(34,211,238,.45)] backdrop-blur-md">
					{props.bottomRightBadge}
				</div>
			) : null}
			{props.ctaText ? (
				<div className="absolute inset-x-8 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-20 flex justify-center">
					<div className="max-w-[86%] rounded-full border border-cyan-300/35 bg-black/45 px-5 py-2 text-center text-base font-black leading-tight text-white/90 shadow-[0_0_20px_rgba(217,70,239,.35)] backdrop-blur-md">
						{props.ctaText}
					</div>
				</div>
			) : null}
			<div
				className="box-border w-full px-9 pt-[calc(5rem+env(safe-area-inset-top))]"
				style={{
					opacity: motion.hookTitleOpacity,
					transform: `translateY(${motion.hookTitleY}px) rotate(-1deg)`,
				}}
			>
				<h1
					className="m-0 max-w-full overflow-hidden font-black text-yellow-300 drop-shadow-[0_4px_24px_rgba(0,0,0,.85)]"
					style={{
						fontSize: titleTypography.fontSize,
						letterSpacing: titleTypography.letterSpacing,
						lineHeight: titleTypography.lineHeight,
						maxHeight: `${titleTypography.lineHeight * 3}em`,
						overflowWrap: "anywhere",
						wordBreak: "break-word",
					}}
				>
					{props.title}
				</h1>
			</div>
			<div className="mt-8 flex flex-1 flex-col items-center px-6 pb-12">
				<div
					className="relative w-full max-w-[860px]"
					style={{
						opacity: motion.hookImgOpacity,
						transform: `scale(${motion.hookImgScale * pulse}) rotate(-3deg)`,
					}}
				>
					<div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-fuchsia-500 via-orange-400 to-yellow-300 opacity-90 blur-[2px]" />
					<div className="relative overflow-hidden rounded-[1.85rem] ring-4 ring-white/95 shadow-[0_28px_80px_rgba(0,0,0,.65)]">
						<Img
							src={props.imageUrl}
							className="h-full w-full object-cover"
							alt=""
						/>
						<div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-fuchsia-950/60 via-transparent to-yellow-400/25" />
					</div>
				</div>
				<div
					className="mt-10 w-full space-y-3 px-6 text-center"
					style={{
						opacity: motion.descOpacity,
						transform: `translateY(${motion.descY}px)`,
					}}
				>
					<p
						className="m-0 max-w-full overflow-hidden font-semibold text-white"
						style={{
							fontSize: descriptionTypography.fontSize,
							letterSpacing: descriptionTypography.letterSpacing,
							lineHeight: descriptionTypography.lineHeight,
							maxHeight: `${descriptionTypography.lineHeight * 4}em`,
							overflowWrap: "anywhere",
							wordBreak: "break-word",
						}}
					>
						{props.description}
					</p>
				</div>
				<div
					className="mt-4 box-border flex w-full max-w-[calc(100%-3rem)] justify-center rounded-2xl border-[3px] border-yellow-300 bg-black/55 px-8 py-5 shadow-xl backdrop-blur-sm"
					style={{
						opacity: motion.priceOpacity,
						transform: `translateY(${motion.priceY}px)`,
					}}
				>
					<p
						className="m-0 max-w-full overflow-hidden text-center font-black text-white"
						style={{
							fontSize: priceTypography.fontSize,
							letterSpacing: priceTypography.letterSpacing,
							lineHeight: priceTypography.lineHeight,
							maxHeight: `${priceTypography.lineHeight * 2}em`,
							overflowWrap: "anywhere",
							wordBreak: "break-word",
						}}
					>
						{props.price}
					</p>
				</div>
			</div>
		</>
	);
};
