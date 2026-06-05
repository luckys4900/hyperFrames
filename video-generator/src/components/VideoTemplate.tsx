import {
	AbsoluteFill,
	Audio,
	Sequence,
	staticFile,
	useCurrentFrame,
	useVideoConfig,
} from "remotion";

import {audioPublicRelativePath} from "../lib/audioPath";
import {SubtitleTelop} from "./SubtitleTelop";
import type {ProductVideoProps} from "../types/product";
import {computeProductMotion, fallbackVoiceoverMeta} from "../templates/productMotion";
import {TemplateA} from "../templates/TemplateA";
import {TemplateB} from "../templates/TemplateB";

export const VideoTemplate = (props: ProductVideoProps) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const vm = props.voiceoverMeta ?? fallbackVoiceoverMeta();
	const motion = computeProductMotion(frame, fps, vm);
	const relAudio = audioPublicRelativePath(props.id);
	const isPop = props.templateId === "b";
	const captionCues = props.captionCues ?? [];
	const hasCaptionCues = captionCues.length > 0;

	const shell = isPop
		? "bg-gradient-to-b from-fuchsia-950 via-purple-950 to-neutral-950 text-white"
		: "bg-gradient-to-b from-slate-900 via-slate-800 to-black text-white";

	return (
		<AbsoluteFill className={shell}>
			{isPop ? (
				<TemplateB motion={motion} props={props} />
			) : (
				<TemplateA motion={motion} props={props} />
			)}

			{vm.enabled && props.hasVoiceover !== false ? (
				<Sequence from={vm.delayFrames} layout="none">
					<Audio src={staticFile(relAudio)} />
				</Sequence>
			) : null}

			{hasCaptionCues ? (
				<SubtitleTelop
					cues={captionCues}
					narrationStartFrame={motion.narrationStart}
					fps={fps}
				/>
			) : null}
		</AbsoluteFill>
	);
};
