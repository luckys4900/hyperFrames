import {AbsoluteFill} from "remotion";

const PARTICLE_KEYS = [
	"a",
	"b",
	"c",
	"d",
	"e",
	"f",
	"g",
	"h",
	"i",
	"j",
	"k",
	"l",
];

/** 背景の軽量オーバーレイ（グラデーション + 低速パーティクル） */
export const BackgroundEffects = () => (
	<AbsoluteFill className="pointer-events-none z-[2] overflow-hidden">
		<div className="absolute inset-0 bg-gradient-to-br from-violet-950/25 via-transparent to-amber-950/20" />
		<div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_30%_20%,rgba(251,191,36,0.08),transparent)]" />
		{PARTICLE_KEYS.map((k, i) => (
			<span
				key={k}
				className="absolute h-1 w-1 rounded-full bg-amber-200/30 vf-kb-particle"
				style={{
					left: `${(i * 63 + 17) % 100}%`,
					top: `${(i * 41 + 23) % 100}%`,
					animationDelay: `${(i % 7) * 0.7}s`,
					animationDuration: `${12 + (i % 5)}s`,
				}}
			/>
		))}
		<style>{`
			@keyframes vf-float {
				0% { transform: translate(0, 0); opacity: 0.25; }
				50% { transform: translate(8px, -14px); opacity: 0.45; }
				100% { transform: translate(-4px, -28px); opacity: 0.2; }
			}
			.vf-kb-particle {
				animation: vf-float linear infinite;
			}
		`}</style>
	</AbsoluteFill>
);
