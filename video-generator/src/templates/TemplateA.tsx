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
