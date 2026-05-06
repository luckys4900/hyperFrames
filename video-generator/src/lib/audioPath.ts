/**
 * Filenames under public/audio-cache/ — shared by TTS scripts and Remotion staticFile().
 */

export function getAudioBasename(productId: string): string {
	return productId.replace(/[^a-zA-Z0-9._-]+/g, "_");
}

export function audioPublicRelativePath(productId: string): string {
	return `audio-cache/${getAudioBasename(productId)}.mp3`;
}

export function audioAbsolutePublicPath(
	projectRoot: string,
	productId: string,
): string {
	// Use simple concatenation to avoid node:path import in browser bundle
	const base = getAudioBasename(productId);
	return `${projectRoot}/public/audio-cache/${base}.mp3`.replace(/\\/g, "/");
}
