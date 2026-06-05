import {synthesizeOpenAiSpeech} from "./openai-tts";
import {synthesizeVoicevoxSpeech} from "./voicevox-tts";

export type TtsProvider = "openai" | "voicevox";

export type SynthesizeSpeechOptions = {
	provider: TtsProvider;
	text: string;
	outPath: string;
	projectRoot: string;
	apiKey?: string | undefined;
};

export function resolveTtsProvider(raw: string | undefined): TtsProvider {
	const provider = (raw ?? process.env.TTS_PROVIDER ?? "openai")
		.trim()
		.toLowerCase();
	if (provider === "voicevox") {
		return "voicevox";
	}
	if (provider === "openai") {
		return "openai";
	}
	throw new Error(`TTS_PROVIDER は openai または voicevox を指定してください: ${raw}`);
}

export async function synthesizeSpeech(opts: SynthesizeSpeechOptions): Promise<void> {
	if (opts.provider === "voicevox") {
		await synthesizeVoicevoxSpeech({
			text: opts.text,
			outPath: opts.outPath,
			tmpDir: `${opts.projectRoot}/tmp/voicevox`.replace(/\\/g, "/"),
		});
		return;
	}

	if (!opts.apiKey) {
		throw new Error(
			"OPENAI_API_KEY が未設定です。OpenAI TTSを使う場合は設定してください。VOICEVOXを使う場合は --tts-provider voicevox を指定してください。",
		);
	}
	await synthesizeOpenAiSpeech({
		apiKey: opts.apiKey,
		text: opts.text,
		outPath: opts.outPath,
	});
}
