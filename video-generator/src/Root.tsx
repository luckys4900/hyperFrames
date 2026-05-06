import type {FC} from "react";

import "./index.css";
import {Composition} from "remotion";
import {
	LandscapeComposition,
	LANDSCAPE_VIDEO_COMPOSITION_ID,
	LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
	LANDSCAPE_VIDEO_FPS,
	LANDSCAPE_VIDEO_HEIGHT,
	LANDSCAPE_VIDEO_WIDTH,
	calculateLandscapeVideoMetadata,
	defaultLandscapePreview,
} from "./compositions/LandscapeComposition";
import {
	MainComposition,
	PRODUCT_VIDEO_COMPOSITION_ID,
	PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
	PRODUCT_VIDEO_FPS,
	PRODUCT_VIDEO_HEIGHT,
	PRODUCT_VIDEO_WIDTH,
	calculateProductVideoMetadata,
	defaultPreviewProduct,
} from "./compositions/MainComposition";

export const RemotionRoot: FC = () => {
	return (
		<>
			<Composition
				id={PRODUCT_VIDEO_COMPOSITION_ID}
				component={MainComposition}
				calculateMetadata={calculateProductVideoMetadata}
				durationInFrames={PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES}
				fps={PRODUCT_VIDEO_FPS}
				width={PRODUCT_VIDEO_WIDTH}
				height={PRODUCT_VIDEO_HEIGHT}
				defaultProps={defaultPreviewProduct}
			/>
			<Composition
				id={LANDSCAPE_VIDEO_COMPOSITION_ID}
				component={LandscapeComposition}
				calculateMetadata={calculateLandscapeVideoMetadata}
				durationInFrames={LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES}
				fps={LANDSCAPE_VIDEO_FPS}
				width={LANDSCAPE_VIDEO_WIDTH}
				height={LANDSCAPE_VIDEO_HEIGHT}
				defaultProps={defaultLandscapePreview}
			/>
		</>
	);
};
