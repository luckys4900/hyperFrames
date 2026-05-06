/** LLM が生成する動画スクリプト（tmp/scripts/{videoId}.json） */

/** SEO / SNS 向け（`generate-script-llm` 出力に任意で含める） */
export type VideoScriptMetadata = {
	/** 検索・クリック向けタイトル */
	seoTitle: string;
	/** 説明欄用（短文） */
	description: string;
	/** 5個前後のハッシュタグ */
	hashtags: string[];
	/** サムネイルに載せる短い言葉（10文字以内） */
	thumbnailText: string;
};

export type VideoScriptScene = {
	timestamp: string;
	narration: string;
	displayText: string;
	/** 空文字可。`gradient:色` やキーワード可 — 後処理で URL に解決 */
	imageUrl: string;
};

export type VideoScriptJson = {
	title: string;
	scenes: VideoScriptScene[];
	/** 省略時は `video-metadata-gen` で補完 */
	metadata?: VideoScriptMetadata | undefined;
};
