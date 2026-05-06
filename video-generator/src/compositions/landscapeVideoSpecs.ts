/** Landscape (16:9) Remotion layout — YouTube 横型ナレーション動画向け */
export const LANDSCAPE_VIDEO_COMPOSITION_ID = "LandscapeVideo";

export const LANDSCAPE_VIDEO_FPS = 30;
export const LANDSCAPE_VIDEO_WIDTH = 1920;
export const LANDSCAPE_VIDEO_HEIGHT = 1080;

export const LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES = 300;

export const LANDSCAPE_VIDEO_MIN_DURATION_FRAMES = 120;

/** ビジュアル（画像レイヤー）のシーン間クロスフェード — 音声 `SCENE_AUDIO_CROSSFADE_SEC` と揃える */
export const LANDSCAPE_VISUAL_CROSSFADE_SEC = 0.2;

/** BGM 既定レベル（dBFS 系・Remotion `volume` は線形ゲインに変換） */
export const DEFAULT_BGM_VOLUME_DB = -18;

/** dB → 線形ゲイン（`Audio` の `volume`） */
export function dbToLinearGain(db: number): number {
	return 10 ** (db / 20);
}
