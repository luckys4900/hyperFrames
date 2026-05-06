/**
 * Template B — ポップ（ネオン・アクセント強め、ティック調）。
 */
import {Img} from "remotion";
import {useCurrentFrame} from "remotion";

import type {TemplateVisualProps} from "./TemplateA";

export const TemplateB = ({props, motion}: TemplateVisualProps) => {
	const frame = useCurrentFrame();
	const pulse = 1 + 0.03 * Math.sin(frame / 28);

	return (
		<>
			<div className="absolute left-0 right-0 top-10 px-8">
				<div
					className="inline-block rounded-full bg-gradient-to-r from-pink-500 via-violet-500 to-cyan-400 px-5 py-2 text-sm font-black uppercase tracking-[0.2em] text-white shadow-lg"
					style={{opacity: motion.hookTitleOpacity, transform: "scale(1.02)"}}
				>
					NEW DROP
				</div>
			</div>
			<div
				className="px-9 pt-20"
				style={{
					opacity: motion.hookTitleOpacity,
					transform: `translateY(${motion.hookTitleY}px) rotate(-1deg)`,
				}}
			>
				<h1 className="text-[2.95rem] font-black leading-[1.08] tracking-tight text-yellow-300 drop-shadow-[0_4px_24px_rgba(0,0,0,.85)]">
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
					className="mt-8 w-full space-y-3 px-6 text-center"
					style={{
						opacity: motion.descOpacity,
						transform: `translateY(${motion.descY}px)`,
					}}
				>
					<p className="text-2xl font-semibold leading-relaxed text-white">
						{props.description}
					</p>
				</div>
				<div
					className="mt-4 inline-flex rounded-2xl border-[3px] border-yellow-300 bg-black/55 px-8 py-5 shadow-xl backdrop-blur-sm"
					style={{
						opacity: motion.priceOpacity,
						transform: `translateY(${motion.priceY}px)`,
					}}
				>
					<p className="text-[3.1rem] font-black leading-none tracking-tight text-white">
						{props.price}
					</p>
				</div>
			</div>
		</>
	);
};
