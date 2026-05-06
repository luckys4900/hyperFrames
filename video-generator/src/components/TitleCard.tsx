type TitleCardProps = {
	title: string;
	opacity: number;
	offsetY: number;
};

export const TitleCard = ({title, opacity, offsetY}: TitleCardProps) => {
	return (
		<div
			className="px-10 pt-14"
			style={{opacity, transform: `translateY(${offsetY}px)`}}
		>
			<h1 className="text-5xl font-bold leading-tight text-white drop-shadow-lg">
				{title}
			</h1>
		</div>
	);
};
