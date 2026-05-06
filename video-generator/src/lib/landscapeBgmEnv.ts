/**
 * Landscape BGM — Node スクリプト用（`public/` 実体の存在確認付き）
 */
import * as fs from "node:fs";
import * as path from "node:path";

import type {ResolvedLandscapeBgm} from "./landscapeBgmEnvPublic";
import {parseLandscapeBgmFromEnvNoFs} from "./landscapeBgmEnvPublic";

export type {ResolvedLandscapeBgm} from "./landscapeBgmEnvPublic";

/** `projectRoot` は `public/` を含む Remotion プロジェクトルート（通常 `process.cwd()`） */
export function resolveLandscapeBgmFromEnv(
	projectRoot: string,
	env: NodeJS.ProcessEnv = process.env,
): ResolvedLandscapeBgm {
	const parsed = parseLandscapeBgmFromEnvNoFs(env);
	if (!parsed.bgmPublicRelativePath) {
		return {};
	}

	const abs = path.join(projectRoot, "public", parsed.bgmPublicRelativePath);
	if (!fs.existsSync(abs)) {
		return {};
	}

	return parsed;
}
