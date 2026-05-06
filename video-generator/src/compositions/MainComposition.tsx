import type {FC} from "react";

import type {ProductInputProps, ProductVideoProps} from "../types/product";
import {VideoTemplate} from "../components/VideoTemplate";
import {
	PRODUCT_VIDEO_COMPOSITION_ID,
	PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
	PRODUCT_VIDEO_FPS,
	PRODUCT_VIDEO_HEIGHT,
	PRODUCT_VIDEO_WIDTH,
} from "./productVideoSpecs";

export {calculateProductVideoMetadata} from "./calculateProductMetadata";

export const MainComposition: FC<ProductVideoProps> = (props) => {
	return <VideoTemplate {...props} />;
};

export {
	PRODUCT_VIDEO_COMPOSITION_ID,
	PRODUCT_VIDEO_FPS,
	PRODUCT_VIDEO_WIDTH,
	PRODUCT_VIDEO_HEIGHT,
	PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
};

export const defaultPreviewProduct: ProductInputProps = {
	id: "preview",
	title: "プレビュー用タイトル",
	description:
		"Studio で `public/audio-cache/preview.mp3` を置くとナレーション込みプレビューが可能です。Props で templateId を \"a\"（シンプル）/ \"b\"（ポップ）に切り替え可能です。",
	price: "¥0（デモ）",
	imageUrl: "https://picsum.photos/seed/preview/800/900",
	templateId: "a",
};
