/**
 * url-pipeline 用: 各ステップの完了状態を tmp/cache/{videoId}.json に保存
 */
import * as fs from "node:fs";
import * as path from "node:path";

export type PipelineStepKey = "audio" | "transcript" | "script" | "tts" | "render";

export type StepRecord = {
	completedAt: string;
	artifact?: string;
};

export type PipelineCacheFile = {
	videoId: string;
	sourceUrl?: string;
	steps: Partial<Record<PipelineStepKey, StepRecord>>;
	updatedAt: string;
};

export function cacheFilePath(projectRoot: string, videoId: string): string {
	return path.join(projectRoot, "tmp", "cache", `${videoId}.json`);
}

export function loadCache(
	projectRoot: string,
	videoId: string,
): PipelineCacheFile | null {
	const p = cacheFilePath(projectRoot, videoId);
	if (!fs.existsSync(p)) {
		return null;
	}
	try {
		const raw: unknown = JSON.parse(fs.readFileSync(p, "utf8"));
		if (!raw || typeof raw !== "object") {
			return null;
		}
		const o = raw as Partial<PipelineCacheFile>;
		if (o.videoId !== videoId) {
			return null;
		}
		return {
			videoId,
			sourceUrl: o.sourceUrl,
			steps:
				o.steps && typeof o.steps === "object" ? o.steps : {},
			updatedAt:
				typeof o.updatedAt === "string"
					? o.updatedAt
					: new Date().toISOString(),
		};
	} catch {
		return null;
	}
}

export function writeCache(projectRoot: string, data: PipelineCacheFile): void {
	const p = cacheFilePath(projectRoot, data.videoId);
	fs.mkdirSync(path.dirname(p), {recursive: true});
	data.updatedAt = new Date().toISOString();
	fs.writeFileSync(p, JSON.stringify(data, null, 2), "utf8");
}

export function markStepDone(
	projectRoot: string,
	videoId: string,
	key: PipelineStepKey,
	artifact?: string,
	sourceUrl?: string,
): void {
	const base = loadCache(projectRoot, videoId);
	const steps = {...(base?.steps ?? {})};
	steps[key] = {
		completedAt: new Date().toISOString(),
		...(artifact ? {artifact} : {}),
	};
	writeCache(projectRoot, {
		videoId,
		sourceUrl: sourceUrl ?? base?.sourceUrl,
		steps,
		updatedAt: new Date().toISOString(),
	});
}

export function clearCacheFile(projectRoot: string, videoId: string): void {
	const p = cacheFilePath(projectRoot, videoId);
	if (fs.existsSync(p)) {
		fs.unlinkSync(p);
	}
}

export function artifactLooksReady(
	step: PipelineStepKey,
	projectRoot: string,
	videoId: string,
	extra?: {outputMp4?: string},
): boolean {
	switch (step) {
		case "audio":
			return fs.existsSync(path.join(projectRoot, "tmp", "audio", `${videoId}.mp3`));
		case "transcript":
			return fs.existsSync(
				path.join(projectRoot, "tmp", "transcripts", `${videoId}.json`),
			);
		case "script":
			return fs.existsSync(path.join(projectRoot, "tmp", "scripts", `${videoId}.json`));
		case "tts": {
			const mp3 = path.join(projectRoot, "tmp", "audio", `${videoId}-narration.mp3`);
			const srt = path.join(
				projectRoot,
				"tmp",
				"subtitles",
				`${videoId}-narration.srt`,
			);
			return fs.existsSync(mp3) && fs.existsSync(srt);
		}
		case "render": {
			const out = extra?.outputMp4;
			return Boolean(out && fs.existsSync(out));
		}
		default:
			return false;
	}
}
