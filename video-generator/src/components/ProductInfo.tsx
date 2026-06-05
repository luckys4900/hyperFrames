type ProductInfoProps = {
	description: string;
	price: string;
	descriptionOpacity: number;
	descriptionOffsetY: number;
	priceOpacity: number;
	priceOffsetY: number;
};

type TextTypography = {
	fontSize: string;
	lineHeight: number;
	letterSpacing?: string;
};

function getTextLength(text: string): number {
	return Array.from(text.replace(/\s+/g, " ").trim()).length;
}

function getDescriptionTypography(description: string): TextTypography {
	const length = getTextLength(description);

	if (length <= 34) {
		return {fontSize: "1.5rem", lineHeight: 1.38};
	}

	if (length <= 58) {
		return {fontSize: "1.34rem", lineHeight: 1.34};
	}

	if (length <= 88) {
		return {fontSize: "1.18rem", lineHeight: 1.3};
	}

	return {fontSize: "1.02rem", lineHeight: 1.26};
}

function getPriceTypography(price: string): TextTypography {
	const length = getTextLength(price);

	if (length <= 8) {
		return {fontSize: "3.25rem", lineHeight: 1.08, letterSpacing: "0"};
	}

	if (length <= 14) {
		return {fontSize: "2.85rem", lineHeight: 1.08, letterSpacing: "0"};
	}

	if (length <= 22) {
		return {fontSize: "2.35rem", lineHeight: 1.1, letterSpacing: "0"};
	}

	return {fontSize: "1.95rem", lineHeight: 1.12, letterSpacing: "0"};
}

export const ProductInfo = ({
	description,
	price,
	descriptionOpacity,
	descriptionOffsetY,
	priceOpacity,
	priceOffsetY,
}: ProductInfoProps) => {
	const descriptionTypography = getDescriptionTypography(description);
	const priceTypography = getPriceTypography(price);

	return (
		<div className="mt-6 box-border w-full space-y-4 px-10">
			<p
				className="m-0 max-w-full overflow-hidden text-zinc-100"
				style={{
					fontSize: descriptionTypography.fontSize,
					lineHeight: descriptionTypography.lineHeight,
					maxHeight: `${descriptionTypography.lineHeight * 4}em`,
					opacity: descriptionOpacity,
					overflowWrap: "anywhere",
					transform: `translateY(${descriptionOffsetY}px)`,
					wordBreak: "break-word",
				}}
			>
				{description}
			</p>
			<p
				className="m-0 max-w-full overflow-hidden font-semibold text-amber-300 drop-shadow"
				style={{
					fontSize: priceTypography.fontSize,
					letterSpacing: priceTypography.letterSpacing,
					lineHeight: priceTypography.lineHeight,
					maxHeight: `${priceTypography.lineHeight * 2}em`,
					opacity: priceOpacity,
					overflowWrap: "anywhere",
					transform: `translateY(${priceOffsetY}px)`,
					wordBreak: "break-word",
				}}
			>
				{price}
			</p>
		</div>
	);
};
