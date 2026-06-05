/** Runtime narration timing injected by calculateMetadata / preview fallbacks */
import type {CaptionCue} from "./captions";
import type {TemplateId} from "../templates/templateIds";

export type VoiceoverMeta = {
	enabled: boolean;
	delayFrames: number;
	durationSec: number;
	totalFrames: number;
};

export type Product = {
	id: string;
	title: string;
	description: string;
	price: string;
	imageUrl: string;
	/** If set, OpenAI TTS uses this instead of `description`. */
	ttsText?: string | undefined;
	topLeftBadge?: string | undefined;
	bottomRightBadge?: string | undefined;
	ctaText?: string | undefined;
	/** 未指定時はバッチですべてのテンプレート（a/b）で出力。a = シンプル、b = ポップ。simple/pop でも可 */
	templateId?: string | undefined;
};

/** Props from data file + batch-injected fields (not in source JSON templates). */
export type ProductInputProps = Omit<Product, "templateId"> & {
	templateId: TemplateId;
	captionCues?: CaptionCue[] | undefined;
	/** Absolute path to the TTS audio file (injected by batch script). */
	audioAbsPath?: string | undefined;
	/** Whether the audio file actually exists on disk. */
	hasVoiceover?: boolean | undefined;
};

export type ProductVideoProps = ProductInputProps & {
	voiceoverMeta?: VoiceoverMeta | undefined;
};

export type ProductCatalogItem = Product;

export function narrationTextForTts(p: Pick<Product, "ttsText" | "description" | "id">): string {
	const raw = (p.ttsText ?? p.description).trim();
	if (!raw) {
		throw new Error(`TTS テキストが空です (id=${p.id})`);
	}
	return raw;
}
