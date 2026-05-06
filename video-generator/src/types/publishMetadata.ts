/** output/metadata_{productId}.json の形（投稿そのまま使い回し用） */

import type {TemplateId} from "../templates/templateIds";

export type PublishMetadataFile = {
	productId: string;
	generatedAt: string;
	captions: string[];
	hashtags: string[];
	thumbnails: Partial<Record<TemplateId, string>>;
	videos: Partial<Record<TemplateId, string>>;
};
