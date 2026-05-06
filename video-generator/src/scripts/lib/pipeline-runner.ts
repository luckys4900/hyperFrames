/**
 * パイプライン各ステップの実行・リトライ・1行進捗表示
 */
import {spawnSync} from "node:child_process";

export type RunPipelineStepOptions<T> = {
	stepIndex: number;
	totalSteps: number;
	label: string;
	/** 失敗後の追加試行回数（既定 2 → 最大 3 回試行） */
	maxRetries?: number;
	fn: () => Promise<T> | T;
};

const CLEAR_LINE = "\r\x1b[K";

function formatDurationMs(ms: number): string {
	const sec = ms / 1000;
	return `${sec.toFixed(1)}s`;
}

export async function runPipelineStep<T>(
	opts: RunPipelineStepOptions<T>,
): Promise<T> {
	const maxRetries = opts.maxRetries ?? 2;
	const total = opts.totalSteps;
	const idx = opts.stepIndex;
	let lastErr: Error | undefined;

	for (let attempt = 0; attempt <= maxRetries; attempt++) {
		const start = Date.now();
		const retryHint =
			attempt > 0 ? ` (リトライ ${attempt}/${maxRetries})` : "";
		process.stdout.write(
			`${CLEAR_LINE}[${idx}/${total}] ${opts.label}中${retryHint}...`,
		);

		try {
			const result = await opts.fn();
			const elapsed = formatDurationMs(Date.now() - start);
			process.stdout.write(
				`${CLEAR_LINE}[${idx}/${total}] ${opts.label} 完了 (${elapsed})\n`,
			);
			return result;
		} catch (e) {
			lastErr = e instanceof Error ? e : new Error(String(e));
			if (attempt < maxRetries) {
				process.stdout.write(
					`${CLEAR_LINE}[${idx}/${total}] ${opts.label} 失敗 → リトライ ${attempt + 1}/${maxRetries}: ${lastErr.message}\n`,
				);
				continue;
			}
			process.stdout.write(
				`${CLEAR_LINE}[${idx}/${total}] ${opts.label} 失敗 (${lastErr.message})\n`,
			);
			throw lastErr;
		}
	}

	throw lastErr ?? new Error("runPipelineStep: unreachable");
}

/** スキップ時など、完了表示だけ出す */
export function logStepSkipped(
	stepIndex: number,
	totalSteps: number,
	label: string,
	reason: string,
): void {
	process.stdout.write(
		`${CLEAR_LINE}[${stepIndex}/${totalSteps}] ${label} — スキップ (${reason})\n`,
	);
}

export function spawnTsxScript(
	projectRoot: string,
	scriptRel: string,
	args: string[],
): void {
	const result = spawnSync(
		"npx",
		["tsx", scriptRel, ...args],
		{
			cwd: projectRoot,
			stdio: "inherit",
			env: process.env,
			shell: process.platform === "win32",
		},
	);
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(
			`${scriptRel} が終了コード ${result.status ?? "?"} で失敗しました`,
		);
	}
}
