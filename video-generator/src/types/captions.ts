/** Whisper 転写結果を Remotion で描画する最小単位（単語またはフレーズ） */
export type CaptionPosition = "top" | "center" | "bottom";

export type CaptionCue = {
	text: string;
	startSec: number;
	endSec: number;
	/** 未指定時は `bottom` 扱い（商品テンプレ互換） */
	position?: CaptionPosition | undefined;
};
