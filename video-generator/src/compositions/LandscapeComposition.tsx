import type {FC} from "react";

import {LandscapeTemplate} from "../templates/LandscapeTemplate";
import type {LandscapeUrlVideoInputProps, LandscapeUrlVideoProps} from "../types/urlVideo";
import {
	LANDSCAPE_VIDEO_COMPOSITION_ID,
	LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
	LANDSCAPE_VIDEO_FPS,
	LANDSCAPE_VIDEO_HEIGHT,
	LANDSCAPE_VIDEO_WIDTH,
} from "./landscapeVideoSpecs";

export {calculateLandscapeVideoMetadata} from "./calculateLandscapeMetadata";

export const LandscapeComposition: FC<LandscapeUrlVideoProps> = (props) => (
	<LandscapeTemplate {...props} />
);

/** Studio 用デフォルト（`public/audio-cache/landscape-preview.mp3` で音声プレビュー可能） */
export const defaultLandscapePreview: LandscapeUrlVideoInputProps = {
	id: "landscape-preview",
	title: "横型 1920×1080 プレビュー",
	description:
		"左にビジュアル、右に説明テキスト。タイトルカードのあと本編レイアウトに切り替わります。ナレーション mp3 を置くと長さに同期します。",
	imageUrl: "https://picsum.photos/seed/landscape-hd/1280/720",
	contentScenes: [
		{
			imageUrl: "https://picsum.photos/seed/prev-a/1280/720",
			displayText:
				"1シーン目。**キーワード**は強調表示されます。\n改行で次の行へ。",
		},
		{
			imageUrl: "https://picsum.photos/seed/prev-b/1280/720",
			displayText:
				"2シーン目のビジュアルに**クロスフェード**で切り替わります。",
		},
	],
};

export {
	LANDSCAPE_VIDEO_COMPOSITION_ID,
	LANDSCAPE_VIDEO_FPS,
	LANDSCAPE_VIDEO_WIDTH,
	LANDSCAPE_VIDEO_HEIGHT,
	LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
};
