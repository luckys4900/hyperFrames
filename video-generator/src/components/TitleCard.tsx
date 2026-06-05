type TitleCardProps = {
	title: string;
	opacity: number;
	offsetY: number;
};

type TitleTypography = {
	fontSize: string;
	lineHeight: number;
	letterSpacing: string;
};

function titleLength(title: string): number {
	return Array.from(title.replace(/\s+/g, "").trim()).length;
}

export function getTitleTypography(title: string): TitleTypography {
	const length = titleLength(title);

	if (length <= 12) {
		return {fontSize: "4rem", lineHeight: 1.08, letterSpacing: "0"};
	}

	if (length <= 22) {
		return {fontSize: "3.45rem", lineHeight: 1.1, letterSpacing: "0"};
	}

	if (length <= 34) {
		return {fontSize: "2.95rem", lineHeight: 1.12, letterSpacing: "0"};
	}

	return {fontSize: "2.45rem", lineHeight: 1.14, letterSpacing: "0"};
}

export const TitleCard = ({title, opacity, offsetY}: TitleCardProps) => {
	const typography = getTitleTypography(title);

	return (
		<div
			className="box-border w-full px-12 pt-[calc(4rem+env(safe-area-inset-top))]"
			style={{opacity, transform: `translateY(${offsetY}px)`}}
		>
			<h1
				className="m-0 max-w-full overflow-hidden break-words font-bold text-white drop-shadow-lg"
				style={{
					display: "-webkit-box",
					fontSize: typography.fontSize,
					letterSpacing: typography.letterSpacing,
					lineHeight: typography.lineHeight,
					maxWidth: "100%",
					WebkitBoxOrient: "vertical",
					WebkitLineClamp: 3,
				}}
			>
				{title}
			</h1>
		</div>
	);
};
