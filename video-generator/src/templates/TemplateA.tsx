/**
 * Template A — シンプル縦動画（落ち着いたスレート基調）。
 */
import {Img} from "remotion";

import type {ProductMotionSnapshot} from "./productMotion";
import {ProductInfo} from "../components/ProductInfo";
import {TitleCard} from "../components/TitleCard";
import type {ProductVideoProps} from "../types/product";

export type TemplateVisualProps = {
	props: ProductVideoProps;
	motion: ProductMotionSnapshot;
};

export const TemplateA = ({props, motion}: TemplateVisualProps) => (
	<>
		{props.topLeftBadge ? (
			<div className="absolute left-8 top-[calc(1.5rem+env(safe-area-inset-top))] z-20 rounded-full border border-white/15 bg-white/12 px-4 py-2 text-sm font-bold tracking-[0.08em] text-white shadow-lg backdrop-blur-md">
				{props.topLeftBadge}
			</div>
		) : null}
		{props.bottomRightBadge ? (
			<div className="absolute bottom-48 right-8 z-20 max-w-[42%] rounded-2xl border border-amber-300/70 bg-black/55 px-4 py-3 text-right text-lg font-black leading-tight text-amber-200 shadow-xl backdrop-blur-md">
				{props.bottomRightBadge}
			</div>
		) : null}
		{props.ctaText ? (
			<div className="absolute inset-x-8 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-20 flex justify-center">
				<div className="max-w-[86%] rounded-full border border-white/15 bg-black/45 px-5 py-2 text-center text-base font-bold leading-tight text-white/90 shadow-lg backdrop-blur-md">
					{props.ctaText}
				</div>
			</div>
		) : null}
		<TitleCard
			title={props.title}
			opacity={motion.hookTitleOpacity}
			offsetY={motion.hookTitleY}
		/>
		<div className="mt-10 flex flex-1 flex-col items-center px-8 pb-14">
			<div
				className="relative w-full max-w-[840px] overflow-hidden rounded-3xl shadow-2xl ring-2 ring-white/10"
				style={{
					opacity: motion.hookImgOpacity,
					transform: `scale(${motion.hookImgScale})`,
				}}
			>
				<Img
					src={props.imageUrl}
					className="h-full w-full object-cover"
					alt=""
				/>
				<div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
			</div>
			<ProductInfo
				description={props.description}
				price={props.price}
				descriptionOpacity={motion.descOpacity}
				descriptionOffsetY={motion.descY}
				priceOpacity={motion.priceOpacity}
				priceOffsetY={motion.priceY}
			/>
		</div>
	</>
);
