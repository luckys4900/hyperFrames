/**
 * YouTube URL パイプライン用（横型 LandscapeVideo）の props。
 * （後続 Phase で url-input.json / パイプラインから注入）
 */
import type {CaptionCue} from "./captions";
import type {VoiceoverMeta} from "./product";

/** 本編のシーン別ビジュアル（LLM スクリプトの scene と対応） */
export type LandscapeContentScene = {
	imageUrl: string;
	displayText: string;
};

export type LandscapeUrlVideoInputProps = {
	id: string;
	title: string;
	description: string;
	imageUrl: string;
	/** 複数シーン時はこちらを優先（各 scene の画像・本文） */
	contentScenes?: LandscapeContentScene[] | undefined;
	/** ナレーション原稿（バッチ / TTS で優先） */
	ttsText?: string | undefined;
	captionCues?: CaptionCue[] | undefined;
	/** calculateMetadata が音声の有無を上書きするときに利用 */
	hasVoiceover?: boolean | undefined;
	audioAbsPath?: string | undefined;
	/**
	 * メタ計算へのヒント。`delayFrames` でナレーション開始を指定（0 = 音声・SRT 先頭同期）。
	 * `durationSec` / `totalFrames` は `calculateLandscapeVideoMetadata` が上書きする。
	 */
	voiceoverMeta?: VoiceoverMeta | undefined;
	/** BGM（`BGM_PATH` が `public/` 内に存在するときメタが設定） */
	bgmPublicRelativePath?: string | undefined;
	/** `DEFAULT_BGM_VOLUME_DB` を含む dB から算出した線形ゲイン */
	bgmVolumeLinear?: number | undefined;
};

/** calculateMetadata 適用後も同一形状 */
export type LandscapeUrlVideoProps = LandscapeUrlVideoInputProps;
