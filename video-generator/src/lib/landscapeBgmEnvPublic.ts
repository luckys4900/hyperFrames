/**
 * BGM 用の `.env` 解析（fs なし・Remotion バンドルに安全）
 */
import {
	DEFAULT_BGM_VOLUME_DB,
	dbToLinearGain,
} from "../compositions/landscapeVideoSpecs";

export type ResolvedLandscapeBgm = {
	bgmPublicRelativePath?: string | undefined;
	bgmVolumeLinear?: number | undefined;
};

function parseVolumeDb(env: {BGM_VOLUME_DB?: string | undefined}): number {
	const s = env.BGM_VOLUME_DB?.trim();
	if (!s) {
		return DEFAULT_BGM_VOLUME_DB;
	}
	const n = Number.parseFloat(s);
	return Number.isFinite(n) ? n : DEFAULT_BGM_VOLUME_DB;
}

/** 存在確認なし。`BGM_PATH` があれば `staticFile` 向け相対パスと音量を返す */
export function parseLandscapeBgmFromEnvNoFs(
	env: Record<string, string | undefined> = process.env as Record<
		string,
		string | undefined
	>,
): ResolvedLandscapeBgm {
	const rawPath = env.BGM_PATH?.trim();
	const db = parseVolumeDb(env);
	const volumeLinear = dbToLinearGain(db);

	if (!rawPath) {
		return {};
	}

	let rel = rawPath.replace(/^[/\\]+/, "").replace(/\\/g, "/");
	if (rel.startsWith("public/")) {
		rel = rel.slice("public/".length);
	}

	return {
		bgmPublicRelativePath: rel,
		bgmVolumeLinear: volumeLinear,
	};
}
