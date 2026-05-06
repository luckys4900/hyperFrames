/**
 * 書き起こし → 7 セクション構成の動画スクリプト用プロンプト（トークン節約のため簡潔に）。
 */

const SCHEMA = `{"title":"string","metadata":{"seoTitle":"string","description":"string","hashtags":["#a"],"thumbnailText":"string"},"scenes":[...7件]}`;

const SCENE_FIELDS = `"timestamp":"MM:SS","narration":"15〜40文字・ですます調","displayText":"短い要約","imageUrl":"https://... またはキーワード英語 または gradient:blue"`;

export function buildScriptGenerationPrompt(transcriptText: string): string {
	const body = transcriptText.trim();
	if (!body) {
		throw new Error("書き起こしテキストが空です。");
	}

	return `あなたはYouTubeショート動画のプロ脚本家。次の書き起こしから、視聴維持率が高い台本を **JSON のみ** で返す（説明文・マークダウン禁止）。

【書き起こし】
${body}

【構成（7セクション／scenes は必ずこの順で7件）】
1. フック 0–5秒: 疑問・数字・驚きで引く
2. 導入 5–15秒: テーマと伝える内容
3. 本編① 15–45秒: 具体例・データ
4. 本編② 45–75秒: 比較・体験談
5. まとめ 75–90秒: 要点の再確認
6. CTA 90–100秒: 登録・リンク促し
7. 余韻 100–110秒: 印象的な一言で終える

【ナレーション】15〜40文字。話し言葉・ですます。専門語は噛み砕く。強調は **キーワード** で囲む。

【表示】displayText はナレーションの要約。重要語・数字優先。

【画像】imageUrl は実URL、または検索用の短い英語キーワード、または gradient:色（例 gradient:indigo）。なければ空文字。

【metadata】seoTitle・description（3行程度）・hashtags 5個前後・thumbnailText 10文字以内。

【スキーマ】${SCHEMA}
各 scenes 要素: {${SCENE_FIELDS}}
timestamp は上の時間帯に沿った MM:SS。JSON 以外を一切出さない。`;
}
