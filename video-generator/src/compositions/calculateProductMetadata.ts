import {getAudioDurationInSeconds} from "@remotion/media-utils";
import type {CalculateMetadataFunction} from "remotion";
import {staticFile} from "remotion";

import {audioPublicRelativePath} from "../lib/audioPath";
import type {ProductInputProps, VoiceoverMeta} from "../types/product";
import {
	PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
	PRODUCT_VIDEO_FPS,
	PRODUCT_VIDEO_MIN_DURATION_FRAMES,
} from "./productVideoSpecs";

/** ~0.35s lead for hook before narration */
const NARRATION_DELAY_SEC = 0.35;
/** Hold after last word for CTA / price */
const OUTRO_AFTER_VOICE_SEC = 0.85;

export const calculateProductVideoMetadata: CalculateMetadataFunction<ProductInputProps> =
	async ({props}) => {
		const fps = PRODUCT_VIDEO_FPS;
		const rel = audioPublicRelativePath(props.id);
		const hasVoiceover = props.hasVoiceover ?? !!props.audioAbsPath;
		const captionEndSec =
			props.captionCues?.reduce(
				(max, cue) => Math.max(max, Number.isFinite(cue.endSec) ? cue.endSec : 0),
				0,
			) ?? 0;

		let audioSec = PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES / fps;
		if (hasVoiceover) {
			try {
				const d = await getAudioDurationInSeconds(staticFile(rel));
				if (Number.isFinite(d) && d > 0) {
					audioSec = d;
				}
			} catch {
				audioSec = PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES / fps;
			}
		}

		const delayFrames = Math.max(6, Math.round(NARRATION_DELAY_SEC * fps));
		const outroFrames = Math.max(18, Math.round(OUTRO_AFTER_VOICE_SEC * fps));
		const voiceFrames = Math.max(1, Math.ceil(audioSec * fps));

		let durationInFrames = Math.max(
			PRODUCT_VIDEO_MIN_DURATION_FRAMES,
			delayFrames + voiceFrames + outroFrames,
			delayFrames + Math.ceil(captionEndSec * fps) + outroFrames,
		);

		if (!hasVoiceover) {
			durationInFrames = Math.max(
				durationInFrames,
				PRODUCT_VIDEO_FALLBACK_DURATION_FRAMES,
			);
		}

		const meta: VoiceoverMeta = {
			enabled: hasVoiceover,
			delayFrames,
			durationSec: audioSec,
			totalFrames: durationInFrames,
		};

		return {
			durationInFrames,
			props: {...props, voiceoverMeta: meta},
		};
	};
