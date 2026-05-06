import * as path from "node:path";

import {getAudioBasename} from "./audioPath";

export function captionCacheAbsolutePath(
	projectRoot: string,
	productId: string,
): string {
	return path.join(
		projectRoot,
		"public",
		"audio-cache",
		`${getAudioBasename(productId)}.captions.json`,
	);
}
