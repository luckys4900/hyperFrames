type ProductInfoProps = {
	description: string;
	price: string;
	descriptionOpacity: number;
	descriptionOffsetY: number;
	priceOpacity: number;
	priceOffsetY: number;
};

export const ProductInfo = ({
	description,
	price,
	descriptionOpacity,
	descriptionOffsetY,
	priceOpacity,
	priceOffsetY,
}: ProductInfoProps) => {
	return (
		<div className="mt-6 space-y-4 px-10">
			<p
				className="text-2xl leading-relaxed text-zinc-100"
				style={{
					opacity: descriptionOpacity,
					transform: `translateY(${descriptionOffsetY}px)`,
				}}
			>
				{description}
			</p>
			<p
				className="text-4xl font-semibold text-amber-300 drop-shadow"
				style={{
					opacity: priceOpacity,
					transform: `translateY(${priceOffsetY}px)`,
				}}
			>
				{price}
			</p>
		</div>
	);
};
