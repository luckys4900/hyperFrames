import {getAudioDurationInSeconds} from "@remotion/media-utils";
import type {CalculateMetadataFunction} from "remotion";
import {staticFile} from "remotion";

import {parseLandscapeBgmFromEnvNoFs} from "../lib/landscapeBgmEnvPublic";
import {audioPublicRelativePath} from "../lib/audioPath";
import type {LandscapeUrlVideoInputProps, LandscapeUrlVideoProps} from "../types/urlVideo";
import type {VoiceoverMeta} from "../types/product";
import {
	LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
	LANDSCAPE_VIDEO_FPS,
	LANDSCAPE_VIDEO_MIN_DURATION_FRAMES,
} from "./landscapeVideoSpecs";

const NARRATION_DELAY_SEC = 0.35;
const OUTRO_AFTER_VOICE_SEC = 0.85;

export const calculateLandscapeVideoMetadata: CalculateMetadataFunction<LandscapeUrlVideoInputProps> =
	async ({props}) => {
		const fps = LANDSCAPE_VIDEO_FPS;
		const rel = audioPublicRelativePath(props.id);
		const hasVoiceover = props.hasVoiceover ?? !!props.audioAbsPath;

		let audioSec = LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES / fps;
		if (hasVoiceover) {
			try {
				const d = await getAudioDurationInSeconds(staticFile(rel));
				if (Number.isFinite(d) && d > 0) {
					audioSec = d;
				}
			} catch {
				audioSec = LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES / fps;
			}
		}

		const defaultDelayFrames = Math.max(6, Math.round(NARRATION_DELAY_SEC * fps));
		const delayFrames =
			props.voiceoverMeta?.delayFrames !== undefined
				? Math.max(0, Math.round(props.voiceoverMeta.delayFrames))
				: defaultDelayFrames;
		const outroFrames = Math.max(18, Math.round(OUTRO_AFTER_VOICE_SEC * fps));
		const voiceFrames = Math.max(1, Math.ceil(audioSec * fps));

		let durationInFrames = Math.max(
			LANDSCAPE_VIDEO_MIN_DURATION_FRAMES,
			delayFrames + voiceFrames + outroFrames,
		);

		if (!hasVoiceover) {
			durationInFrames = Math.max(
				durationInFrames,
				LANDSCAPE_VIDEO_FALLBACK_DURATION_FRAMES,
			);
		}

		const meta: VoiceoverMeta = {
			enabled: hasVoiceover,
			delayFrames,
			durationSec: audioSec,
			totalFrames: durationInFrames,
		};

		const bgm = parseLandscapeBgmFromEnvNoFs();

		const nextProps: LandscapeUrlVideoProps = {
			...props,
			voiceoverMeta: meta,
			...bgm,
		};

		return {
			durationInFrames,
			props: nextProps,
		};
	};
