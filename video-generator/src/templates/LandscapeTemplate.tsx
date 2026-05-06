import {
	AbsoluteFill,
	Audio,
	Sequence,
	staticFile,
	useCurrentFrame,
	useVideoConfig,
} from "remotion";

import {LANDSCAPE_VISUAL_CROSSFADE_SEC} from "../compositions/landscapeVideoSpecs";
import {audioPublicRelativePath} from "../lib/audioPath";
import type {LandscapeUrlVideoProps} from "../types/urlVideo";
import {BackgroundEffects} from "./BackgroundEffects";
import {ContentScene} from "./ContentScene";
import {
	computeLandscapeMotion,
	fallbackLandscapeVoiceoverMeta,
} from "./landscapeMotion";
import {outroTailFrames, sceneLayerOpacity} from "./sceneTimeline";
import {SubtitleOverlay} from "./SubtitleOverlay";
import {TitleScene} from "./TitleScene";

const CONTENT_FULL = 96;
const CROSSFADE_SEC = LANDSCAPE_VISUAL_CROSSFADE_SEC;

/** 横型 1920×1080 — ナレーション・字幕オーバーレイ付き（ProductVideo とは独立） */
export const LandscapeTemplate = (props: LandscapeUrlVideoProps) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const vm = props.voiceoverMeta ?? fallbackLandscapeVoiceoverMeta();
	const motion = computeLandscapeMotion(frame, fps, vm);
	const relAudio = audioPublicRelativePath(props.id);

	const visualScenes =
		props.contentScenes && props.contentScenes.length > 0
			? props.contentScenes
			: [
					{
						imageUrl: props.imageUrl,
						displayText: props.description,
					},
				];

	const sceneCount = visualScenes.length;
	const cf = Math.max(6, Math.round(CROSSFADE_SEC * fps));
	const outro = outroTailFrames(fps);
	const timelineEnd = Math.max(CONTENT_FULL + 1, vm.totalFrames - outro);
	const span = timelineEnd - CONTENT_FULL;

	return (
		<AbsoluteFill className="relative bg-neutral-950 text-white">
			<BackgroundEffects />

			{visualScenes.map((sc, i) => {
				const layerOpacity = sceneLayerOpacity(
					frame,
					i,
					sceneCount,
					CONTENT_FULL,
					timelineEnd,
					cf,
				);
				const compound = motion.contentOpacity * layerOpacity;
				const block = span / sceneCount;
				const sceneStartFrame = CONTENT_FULL + i * block;
				const typingStartFrame = sceneStartFrame + cf;

				return (
					<ContentScene
						key={`sc-${props.id}-${String(i)}`}
						title={props.title}
						body={sc.displayText}
						imageUrl={sc.imageUrl?.trim() || props.imageUrl}
						opacity={compound}
						offsetY={motion.contentY}
						sceneStartFrame={sceneStartFrame}
						typingStartFrame={typingStartFrame}
						fps={fps}
						layerIndex={i}
					/>
				);
			})}

			<TitleScene
				title={props.title}
				opacity={motion.titleOpacity}
				offsetY={motion.titleY}
			/>

			{props.bgmPublicRelativePath !== undefined &&
			props.bgmVolumeLinear !== undefined ? (
				<Sequence layout="none">
					<Audio
						src={staticFile(props.bgmPublicRelativePath)}
						volume={() => props.bgmVolumeLinear!}
						loop
					/>
				</Sequence>
			) : null}

			{vm.enabled ? (
				<Sequence from={vm.delayFrames} layout="none">
					<Audio src={staticFile(relAudio)} />
				</Sequence>
			) : null}

			{vm.enabled && props.captionCues && props.captionCues.length > 0 ? (
				<SubtitleOverlay
					cues={props.captionCues}
					narrationStartFrame={motion.narrationStart}
					fps={fps}
				/>
			) : null}
		</AbsoluteFill>
	);
};
