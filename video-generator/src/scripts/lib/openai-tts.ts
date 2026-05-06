/**
 * ElevenLabs 等への差し替えは fetch 差し替えで可能。現在は OpenAI TTS を使用。
 */
import * as fs from "node:fs";
import * as path from "node:path";

export type OpenAiTtsVoice =
	| "alloy"
	| "echo"
	| "fable"
	| "onyx"
	| "nova"
	| "shimmer";

export type SynthesizeOpenAiSpeechOptions = {
	apiKey: string;
	text: string;
	outPath: string;
	model?: string;
	voice?: OpenAiTtsVoice;
};

export async function synthesizeOpenAiSpeech(
	opts: SynthesizeOpenAiSpeechOptions,
): Promise<void> {
	const model = opts.model ?? process.env.OPENAI_TTS_MODEL ?? "tts-1";
	const voice =
		(opts.voice ??
			(process.env.OPENAI_TTS_VOICE as OpenAiTtsVoice | undefined) ??
			"nova");

	const trimmed = opts.text.trim();
	if (!trimmed) {
		throw new Error("TTS に渡すテキストが空です。");
	}

	const response = await fetch("https://api.openai.com/v1/audio/speech", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${opts.apiKey}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			model,
			voice,
			input: trimmed,
			response_format: "mp3",
			speed: 1,
		}),
	});

	if (!response.ok) {
		const detail = await response.text();
		throw new Error(
			`OpenAI TTS 失敗 HTTP ${response.status}: ${detail.slice(0, 800)}`,
		);
	}

	const buf = Buffer.from(await response.arrayBuffer());
	await fs.promises.mkdir(path.dirname(opts.outPath), {recursive: true});
	await fs.promises.writeFile(opts.outPath, buf);
}
