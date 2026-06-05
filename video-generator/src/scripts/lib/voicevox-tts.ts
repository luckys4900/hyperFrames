import * as fs from "node:fs";
import * as path from "node:path";
import {spawnSync} from "node:child_process";
import {randomUUID} from "node:crypto";

const DEFAULT_VOICEVOX_BASE_URL = "http://127.0.0.1:50021";
const DEFAULT_VOICEVOX_SPEAKER_ID = 1;

export type SynthesizeVoicevoxSpeechOptions = {
	text: string;
	outPath: string;
	baseUrl?: string;
	speakerId?: number;
	tmpDir?: string;
};

function resolveVoicevoxBaseUrl(baseUrl: string | undefined): string {
	return (baseUrl ?? process.env.VOICEVOX_BASE_URL ?? DEFAULT_VOICEVOX_BASE_URL)
		.trim()
		.replace(/\/+$/, "");
}

function resolveVoicevoxSpeakerId(speakerId: number | undefined): number {
	const raw = speakerId ?? Number(process.env.VOICEVOX_SPEAKER_ID ?? "");
	if (Number.isFinite(raw) && raw >= 0) {
		return raw;
	}
	return DEFAULT_VOICEVOX_SPEAKER_ID;
}

function voicevoxUrl(baseUrl: string, pathname: string, params: URLSearchParams): string {
	const url = new URL(pathname, `${baseUrl}/`);
	for (const [key, value] of params) {
		url.searchParams.set(key, value);
	}
	return url.toString();
}

function voicevoxConnectionError(baseUrl: string, cause: unknown): Error {
	const detail = cause instanceof Error ? cause.message : String(cause);
	return new Error(
		`VOICEVOX Engine に接続できませんでした: ${baseUrl}。VOICEVOX Engine を起動し、VOICEVOX_BASE_URL を確認してください。詳細: ${detail}`,
	);
}

function convertWavToMp3(wavPath: string, outPath: string): void {
	const result = spawnSync(
		"ffmpeg",
		[
			"-y",
			"-i",
			wavPath,
			"-acodec",
			"libmp3lame",
			"-q:a",
			"4",
			outPath,
		],
		{
			encoding: "utf8",
			shell: process.platform === "win32",
			env: process.env,
		},
	);
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(
			`ffmpeg による VOICEVOX WAV から MP3 への変換に失敗しました: ${
				result.stderr?.slice(0, 800) ?? ""
			}`,
		);
	}
}

export async function synthesizeVoicevoxSpeech(
	opts: SynthesizeVoicevoxSpeechOptions,
): Promise<void> {
	const trimmed = opts.text.trim();
	if (!trimmed) {
		throw new Error("VOICEVOX TTS に渡すテキストが空です。");
	}

	const baseUrl = resolveVoicevoxBaseUrl(opts.baseUrl);
	const speakerId = resolveVoicevoxSpeakerId(opts.speakerId);
	const tmpRoot = opts.tmpDir ?? path.join(process.cwd(), "tmp", "voicevox");
	await fs.promises.mkdir(tmpRoot, {recursive: true});
	await fs.promises.mkdir(path.dirname(opts.outPath), {recursive: true});

	const baseName = path.basename(opts.outPath, path.extname(opts.outPath));
	const wavPath = path.join(
		tmpRoot,
		`${baseName}-${Date.now()}-${randomUUID()}.wav`,
	);

	try {
		let queryResponse: Response;
		try {
			queryResponse = await fetch(
				voicevoxUrl(
					baseUrl,
					"audio_query",
					new URLSearchParams({text: trimmed, speaker: String(speakerId)}),
				),
				{method: "POST"},
			);
		} catch (error) {
			throw voicevoxConnectionError(baseUrl, error);
		}

		if (!queryResponse.ok) {
			const detail = await queryResponse.text();
			throw new Error(
				`VOICEVOX audio_query が失敗しました (HTTP ${queryResponse.status}): ${detail.slice(0, 800)}`,
			);
		}

		const audioQuery: unknown = await queryResponse.json();

		let synthesisResponse: Response;
		try {
			synthesisResponse = await fetch(
				voicevoxUrl(
					baseUrl,
					"synthesis",
					new URLSearchParams({speaker: String(speakerId)}),
				),
				{
					method: "POST",
					headers: {"Content-Type": "application/json"},
					body: JSON.stringify(audioQuery),
				},
			);
		} catch (error) {
			throw voicevoxConnectionError(baseUrl, error);
		}

		if (!synthesisResponse.ok) {
			const detail = await synthesisResponse.text();
			throw new Error(
				`VOICEVOX synthesis が失敗しました (HTTP ${synthesisResponse.status}): ${detail.slice(0, 800)}`,
			);
		}

		const wav = Buffer.from(await synthesisResponse.arrayBuffer());
		await fs.promises.writeFile(wavPath, wav);
		convertWavToMp3(wavPath, opts.outPath);
	} finally {
		await fs.promises.rm(wavPath, {force: true}).catch(() => undefined);
	}
}
