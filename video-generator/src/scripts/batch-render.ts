/**
 * Batch: TTS (mp3) → Whisper 字幕 cues → Remotion render（テンプレ a/b）→ 投稿メタデータ・サムネ。
 * Usage:
 *   npx tsx src/scripts/batch-render.ts [data.json|.csv] [--skip-tts] [--skip-tts=false]
 *       [--skip-captions] [--force-recaption] [--skip-metadata]
 *
 *   Google Sheet から実行:
 *   npx tsx src/scripts/batch-render.ts --sheet-id <SPREADSHEET_ID> [--sheet-name タブ名]
 *       [--sheet-if-changed]  # Drive の更新時刻が前回と同じなら全処理スキップ
 *
 *   並列レンダリング（Remotion は最大 --concurrency 本まで同時実行、デフォルト 2）
 *       [--concurrency=4]
 *
 * 出力: output/output_{id}_{templateId}.mp4, metadata_{id}.json, thumbnails/{id}_{t}.png
 */
import "dotenv/config";

import * as fs from "node:fs";
import * as path from "node:path";
import {spawnSync} from "node:child_process";

import {captionCacheAbsolutePath} from "../lib/captionCachePath";
import {audioAbsolutePublicPath} from "../lib/audioPath";
import {PRODUCT_VIDEO_COMPOSITION_ID} from "../compositions/productVideoSpecs";
import {resolveTemplateIdsForProduct} from "../templates/templateIds";
import type {TemplateId} from "../templates/templateIds";
import type {CaptionCue} from "../types/captions";
import type {PublishMetadataFile} from "../types/publishMetadata";
import {
	narrationTextForTts,
	type Product,
	type ProductInputProps,
} from "../types/product";
import {
	createSheetsJwtFromKeyFile,
	fetchSpreadsheetModifiedTimeIso,
	loadProductsFromGoogleSheet,
	readSheetSyncCache,
	resolveServiceAccountKeyPath,
	writeSheetSyncCache,
} from "./lib/load-products-from-sheet";
import {loadProducts} from "./lib/load-products";
import {fetchPublishCopyFromOpenAi} from "./lib/openai-social-metadata";
import {generatePseudoCaptionCues} from "./lib/pseudo-captions";
import {resolveTtsProvider, synthesizeSpeech} from "./lib/tts-provider";
import {transcribeAudioToCaptionCues} from "./lib/whisper-openai";

function shouldSkipTts(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--skip-tts=false" || l === "--skip-tts=0") {
			return false;
		}
		if (l === "--skip-tts" || l === "--skip-tts=true" || l === "--skip-tts=1") {
			return true;
		}
	}
	return false;
}

function shouldSkipCaptions(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--skip-captions=false" || l === "--skip-captions=0") {
			return false;
		}
		if (
			l === "--skip-captions" ||
			l === "--skip-captions=true" ||
			l === "--skip-captions=1"
		) {
			return true;
		}
	}
	return false;
}

function shouldSkipMetadata(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--skip-metadata=false" || l === "--skip-metadata=0") {
			return false;
		}
		if (
			l === "--skip-metadata" ||
			l === "--skip-metadata=true" ||
			l === "--skip-metadata=1"
		) {
			return true;
		}
	}
	return false;
}

type CaptionProvider = "openai" | "pseudo";

function resolveCaptionProvider(argv: string[]): CaptionProvider {
	const raw =
		cliOptionValue(argv, ["--caption-provider"]) ??
		process.env.CAPTION_PROVIDER ??
		"openai";
	const provider = raw.trim().toLowerCase();
	if (provider === "pseudo") {
		return "pseudo";
	}
	if (provider === "openai" || provider === "whisper") {
		return "openai";
	}
	throw new Error(
		`--caption-provider は openai または pseudo を指定してください: ${raw}`,
	);
}

function positionalArgs(argv: string[]): string[] {
	const args: string[] = [];
	for (let i = 0; i < argv.length; i++) {
		const current = argv[i];
		const prev = argv[i - 1];
		if (!current || current.startsWith("--")) {
			continue;
		}
		if (prev && prev.startsWith("--") && !prev.includes("=")) {
			continue;
		}
		args.push(current);
	}
	return args;
}

/** `--flag value` または `--flag=value` の値を取得（Sheet 用オプション）。 */
function cliOptionValue(argv: string[], flags: string[]): string | undefined {
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === undefined) {
			continue;
		}
		for (const f of flags) {
			const eq = `${f}=`;
			if (a === f) {
				const next = argv[i + 1];
				if (next !== undefined && !next.startsWith("--")) {
					return next;
				}
				return "";
			}
			if (a.startsWith(eq)) {
				return a.slice(eq.length);
			}
		}
	}
	return undefined;
}

function shouldSheetIfChanged(argv: string[]): boolean {
	for (const a of argv) {
		const l = a.toLowerCase();
		if (l === "--sheet-if-changed=false" || l === "--sheet-if-changed=0") {
			return false;
		}
		if (
			l === "--sheet-if-changed" ||
			l === "--sheet-if-changed=true" ||
			l === "--sheet-if-changed=1"
		) {
			return true;
		}
	}
	return false;
}

function parseConcurrency(argv: string[]): number {
	const requested = argv.some(
		(a) => a === "--concurrency" || a.startsWith("--concurrency="),
	);
	const raw = cliOptionValue(argv, ["--concurrency"]);
	if (!requested) {
		return 2;
	}
	if (raw === undefined || raw.trim() === "") {
		throw new Error(
			"--concurrency には 1〜64 の整数を指定してください（例: --concurrency 4）。",
		);
	}
	const n = Number.parseInt(raw.trim(), 10);
	if (!Number.isFinite(n) || n < 1) {
		throw new Error(
			"--concurrency は 1 以上の整数を指定してください。",
		);
	}
	if (n > 64) {
		console.warn(
			`--concurrency ${n} はメモリ保護のため 64 に制限します。`,
		);
		return 64;
	}
	return n;
}

type ProductRenderContext = {
	product: Product;
	metaLabel: string;
	tpls: TemplateId[];
	captionCues: CaptionCue[] | undefined;
	propsByTemplate: Partial<Record<TemplateId, string>>;
	videoByTemplate: Partial<Record<TemplateId, string>>;
};

function loadCaptionCueCache(filePath: string): CaptionCue[] {
	const raw = fs.readFileSync(filePath, "utf8");
	const data: unknown = JSON.parse(raw);
	if (!Array.isArray(data)) {
		throw new Error("字幕 JSON は CaptionCue[] の配列である必要があります。");
	}
	return data.map((row: unknown) => {
		const r = row as CaptionCue;
		if (
			typeof r.text !== "string" ||
			typeof r.startSec !== "number" ||
			typeof r.endSec !== "number"
		) {
			throw new Error("字幕アイテムの形式が不正です。");
		}
		return {
			text: r.text,
			startSec: r.startSec,
			endSec: r.endSec,
		};
	});
}

function runNpxWithRetry(
	projectRoot: string,
	args: string[],
	label: string,
	retries = 2,
): void {
	let lastExit = -1;
	for (let attempt = 0; attempt <= retries; attempt++) {
		const result = spawnSync("npx", args, {
			cwd: projectRoot,
			stdio: "inherit",
			env: process.env,
			shell: process.platform === "win32",
		});
		if (result.error) {
			throw result.error;
		}
		if (result.status === 0) {
			return;
		}
		lastExit = result.status ?? -1;
		if (attempt < retries) {
			console.warn(`${label}: 終了コード ${lastExit} → リトライ ${attempt + 1}/${retries}`);
		}
	}
	throw new Error(`${label}: npx が失敗 (exit ${lastExit})`);
}

async function main(): Promise<void> {
	const argv = process.argv.slice(2);
	const skipTts = shouldSkipTts(argv);
	const skipCaptions = shouldSkipCaptions(argv);
	const skipMetadata = shouldSkipMetadata(argv);
	const captionProvider = resolveCaptionProvider(argv);
	const ttsProvider = resolveTtsProvider(cliOptionValue(argv, ["--tts-provider"]));
	const forceRecaption = argv.includes("--force-recaption");
	const concurrency = parseConcurrency(argv);
	const npxRetriesHeavy = concurrency > 1 ? 3 : 2;
	const positional = positionalArgs(argv);

	const projectRoot = path.resolve(__dirname, "..", "..");
	const sheetSyncCachePath = path.join(projectRoot, "output", ".sheet-drive-sync.json");

	const sheetIdRaw = cliOptionValue(argv, ["--sheet-id"]);
	const sheetId = sheetIdRaw?.trim() || undefined;
	const sheetTitleRaw = cliOptionValue(argv, ["--sheet-name", "--sheet-tab"]);
	const sheetTitle = sheetTitleRaw?.trim() || undefined;
	const sheetIfChanged = shouldSheetIfChanged(argv);
	const idFilter = cliOptionValue(argv, ["--id"])?.trim();
	const firstPositional = positional[0];

	if (sheetId && firstPositional !== undefined) {
		throw new Error(
			"--sheet-id 指定時は JSON/CSV のパスを先頭引数に渡せません（データはシートのみ）。",
		);
	}
	const sheetRequested = argv.some(
		(a) => a === "--sheet-id" || a.startsWith("--sheet-id="),
	);
	if (sheetRequested && !sheetId) {
		throw new Error(
			"--sheet-id には Spreadsheet ID を指定してください（例: --sheet-id <ID>）。",
		);
	}

	let products: Product[];
	let dataSourceLabel: string;
	let sheetDriveModifiedTime: string | undefined;

	if (sheetId) {
		const jwt = createSheetsJwtFromKeyFile(resolveServiceAccountKeyPath());
		if (sheetIfChanged) {
			sheetDriveModifiedTime = await fetchSpreadsheetModifiedTimeIso(sheetId, jwt);
			const cache = readSheetSyncCache(sheetSyncCachePath);
			const prev = cache.entries[sheetId]?.modifiedTime;
			if (prev === sheetDriveModifiedTime) {
				console.log(
					`Google Sheet ${sheetId}: Drive の modifiedTime に変化なし (${sheetDriveModifiedTime})。バッチをスキップします。`,
				);
				return;
			}
			console.log(
				`Google Sheet ${sheetId}: 更新を検知 (${prev ?? "（キャッシュなし・初回）"} → ${sheetDriveModifiedTime})`,
			);
		}
		products = await loadProductsFromGoogleSheet({
			spreadsheetId: sheetId,
			jwt,
			sheetTitle,
		});
		dataSourceLabel = `Google Sheet ${sheetId}${sheetTitle ? ` / ${sheetTitle}` : ""}`;
	} else {
		const defaultData = path.join(projectRoot, "src", "data", "products.json");
		const dataPath = path.resolve(firstPositional ?? defaultData);
		if (!fs.existsSync(dataPath)) {
			throw new Error(`データファイルが見つかりません: ${dataPath}`);
		}
		products = loadProducts(dataPath);
		dataSourceLabel = dataPath;
	}

	if (idFilter) {
		const before = products.length;
		products = products.filter((product) => product.id === idFilter);
		if (products.length === 0) {
			throw new Error(
				`--id ${idFilter} に一致する商品がありません（元データ ${before} 件）。`,
			);
		}
		dataSourceLabel = `${dataSourceLabel} / id=${idFilter}`;
	}

	if (products.length === 0) {
		throw new Error("レンダリング対象のレコードがありません。");
	}

	const plannedClips = products.reduce(
		(n, p) => n + resolveTemplateIdsForProduct(p.templateId).length,
		0,
	);
	console.log(
		`対象商品 ${products.length} 件、展開後レンダリング ${plannedClips} 本（${dataSourceLabel}）`,
	);

	fs.mkdirSync(path.join(projectRoot, "public", "audio-cache"), {
		recursive: true,
	});

	const outputDir = path.join(projectRoot, "output");
	const propsDir = path.join(outputDir, "props-temp");
	const thumbDir = path.join(outputDir, "thumbnails");
	fs.mkdirSync(propsDir, {recursive: true});

	const entryRel = path.join("src", "index.ts");
	const totalProducts = products.length;

	const toCliPath = (filePath: string) =>
		path.relative(projectRoot, filePath).split(path.sep).join("/");

	const openAiApiKey = process.env.OPENAI_API_KEY;
	const apiKey = ttsProvider === "voicevox" ? "voicevox" : openAiApiKey;

	const {default: pLimit} = await import("p-limit");
	const renderLimit = pLimit(concurrency);

	console.log(`Remotion 同時実行上限: ${concurrency} 本（動画レンダー／サムネ still）`);

	type RenderJob = {
		ctx: ProductRenderContext;
		templateId: TemplateId;
		outFile: string;
		propsFile: string;
		jobOrdinal: number;
	};

	const contexts: ProductRenderContext[] = [];

	for (let i = 0; i < products.length; i++) {
		const product = products[i];
		const tpls = resolveTemplateIdsForProduct(product.templateId);
		const metaLabel = `${i + 1}/${totalProducts}`;

		console.log(
			`[準備 ${metaLabel}] 商品 ${product.id} — TTS・字幕・props（${tpls.length} テンプレ）`,
		);

		if (!skipTts) {
			if (!apiKey) {
				throw new Error(
					"OPENAI_API_KEY が未設定です (--skip-tts でスキップ可能、音声なし出力)。",
				);
			}
			const text = narrationTextForTts(product);
			const audioOut = audioAbsolutePublicPath(projectRoot, product.id);
			console.log(`[${metaLabel}] TTS (${ttsProvider}) 生成 → ${audioOut}`);
			await synthesizeSpeech({
				provider: ttsProvider,
				apiKey,
				text,
				outPath: audioOut,
				projectRoot,
			});
		} else {
			console.warn(
				`[${metaLabel}] --skip-tts: 音声ファイルを再利用／未生成 (${product.id})`,
			);
		}

		const audioPath = audioAbsolutePublicPath(projectRoot, product.id);
		const captionJsonPath = captionCacheAbsolutePath(projectRoot, product.id);

		let captionCues: CaptionCue[] | undefined;

		if (!skipCaptions && captionProvider === "pseudo") {
			const text = narrationTextForTts(product);
			const pseudoCaptionCues = generatePseudoCaptionCues(text);
			captionCues = pseudoCaptionCues;
			console.log(
				`[${metaLabel}] 疑似字幕: ttsText/description から生成 (${pseudoCaptionCues.length} cues)`,
			);
		} else if (!skipCaptions && fs.existsSync(audioPath)) {
			try {
				const language = process.env.OPENAI_WHISPER_LANGUAGE ?? "ja";
				if (fs.existsSync(captionJsonPath) && !forceRecaption) {
					captionCues = loadCaptionCueCache(captionJsonPath);
					console.log(
						`[${metaLabel}] 字幕: キャッシュ読込 (${captionCues.length} cues)`,
					);
				} else if (openAiApiKey) {
					console.log(`[${metaLabel}] Whisper 字幕生成中…`);
					captionCues = await transcribeAudioToCaptionCues({
						apiKey: openAiApiKey,
						audioPath,
						language,
					});
					if (captionCues.length === 0) {
						console.warn(`[${metaLabel}] Whisper が空の結果を返しました。`);
					} else {
						fs.writeFileSync(
							captionJsonPath,
							JSON.stringify(captionCues, null, 2),
							"utf8",
						);
						console.log(`[${metaLabel}] 字幕キャッシュ保存 → ${captionJsonPath}`);
					}
				} else {
					console.warn(
						`[${metaLabel}] OPENAI_API_KEY なしのため字幕生成をスキップ（mp3 のみ）`,
					);
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e);
				console.warn(`[${metaLabel}] 字幕処理に失敗 (${msg})`);
			}
		} else if (skipCaptions) {
			console.warn(`[${metaLabel}] --skip-captions`);
		}

		const propsByTemplate: Partial<Record<TemplateId, string>> = {};

		for (const templateId of tpls) {
			const propsFile = path.join(
				propsDir,
				`${product.id}_${templateId}.json`,
			);

			const {templateId: _omit, ...rest} = product;
			void _omit;

			const payload: ProductInputProps = {
				...(rest as Omit<Product, "templateId">),
				templateId,
				audioAbsPath: audioPath,
				hasVoiceover: fs.existsSync(audioPath),
			};
			if (captionCues && captionCues.length > 0) {
				payload.captionCues = captionCues;
			}

			fs.writeFileSync(propsFile, JSON.stringify(payload, null, 2), "utf8");
			propsByTemplate[templateId] = propsFile;
		}

		contexts.push({
			product,
			metaLabel,
			tpls,
			captionCues,
			propsByTemplate,
			videoByTemplate: {},
		});
	}

	const renderJobs: RenderJob[] = [];
	let jobOrd = 0;
	for (const ctx of contexts) {
		for (const templateId of ctx.tpls) {
			jobOrd++;
			const propsFile = ctx.propsByTemplate[templateId];
			if (!propsFile) {
				continue;
			}
			renderJobs.push({
				ctx,
				templateId,
				outFile: path.join(
					outputDir,
					`output_${ctx.product.id}_${templateId}.mp4`,
				),
				propsFile,
				jobOrdinal: jobOrd,
			});
		}
	}

	const totalRenderJobs = renderJobs.length;
	let renderCompleted = 0;

	await Promise.all(
		renderJobs.map((job) =>
			renderLimit(async () => {
				const subLabel = `${job.ctx.metaLabel} tmpl=${job.templateId}`;
				console.log(
					`[レンダー 開始 ${job.jobOrdinal}/${totalRenderJobs}] ${job.ctx.product.id} (${job.templateId})`,
				);
				runNpxWithRetry(
					projectRoot,
					[
						"remotion",
						"render",
						entryRel,
						PRODUCT_VIDEO_COMPOSITION_ID,
						toCliPath(job.outFile),
						`--props=${toCliPath(job.propsFile)}`,
					],
					`${subLabel} render`,
					npxRetriesHeavy,
				);
				job.ctx.videoByTemplate[job.templateId] = job.outFile;
				renderCompleted++;
				console.log(
					`[レンダー 進捗] ${renderCompleted}/${totalRenderJobs} 本完了 → ${path.basename(job.outFile)}`,
				);
			}),
		),
	);

	for (const ctx of contexts) {
		const {product, metaLabel, tpls, propsByTemplate, videoByTemplate} = ctx;

		if (!skipMetadata) {
			fs.mkdirSync(thumbDir, {recursive: true});

			let captions: string[] = [];
			let hashtags: string[] = [];
			if (openAiApiKey) {
				try {
					const pack = await fetchPublishCopyFromOpenAi({
						apiKey: openAiApiKey,
						product,
						maxRetries: 2,
					});
					captions = pack.captions;
					hashtags = pack.hashtags;
					console.log(`[${metaLabel}] SNS 文案・タグ生成（Chat API）`);
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e);
					console.warn(`[${metaLabel}] SNS 文案生成に失敗（スキップ）: ${msg}`);
				}
			} else {
				console.warn(
					`[${metaLabel}] OPENAI_API_KEY なしのため SNS 文案は空（サムネのみ試行）`,
				);
			}

			const metaOut: PublishMetadataFile = {
				productId: product.id,
				generatedAt: new Date().toISOString(),
				captions,
				hashtags,
				thumbnails: {},
				videos: {},
			};

			const stillTargets = tpls.filter(
				(t) => propsByTemplate[t] && videoByTemplate[t],
			);
			const stillTotal = stillTargets.length;
			const stillLimit = pLimit(concurrency);
			let stillDone = 0;

			await Promise.all(
				stillTargets.map((templateId) =>
					stillLimit(async () => {
						const propsAbs = propsByTemplate[templateId];
						const vidAbs = videoByTemplate[templateId];
						if (!propsAbs || !vidAbs) {
							return;
						}

						metaOut.videos[templateId] = toCliPath(vidAbs);

						const pngAbs = path.join(
							thumbDir,
							`${product.id}_${templateId}.png`,
						);
						try {
							runNpxWithRetry(
								projectRoot,
								[
									"remotion",
									"still",
									entryRel,
									PRODUCT_VIDEO_COMPOSITION_ID,
									toCliPath(pngAbs),
									"--frame=0",
									`--props=${toCliPath(propsAbs)}`,
								],
								`[${metaLabel}] still ${templateId}`,
								npxRetriesHeavy,
							);
							metaOut.thumbnails[templateId] = toCliPath(pngAbs);
						} catch (e) {
							const msg = e instanceof Error ? e.message : String(e);
							console.warn(
								`[${metaLabel}] サムネ still 失敗 (${templateId}): ${msg}`,
							);
						}
						stillDone++;
						console.log(
							`[サムネ 進捗] 商品 ${product.id} ${stillDone}/${stillTotal} (${templateId})、全体 ${metaLabel}`,
						);
					}),
				),
			);

			const metadataPath = path.join(outputDir, `metadata_${product.id}.json`);
			fs.writeFileSync(
				metadataPath,
				JSON.stringify(metaOut, null, 2),
				"utf8",
			);
			console.log(`[${metaLabel}] メタデータ保存 → ${metadataPath}`);
		} else {
			console.warn(`[${metaLabel}] --skip-metadata`);
		}
	}

	if (sheetId && sheetIfChanged && sheetDriveModifiedTime) {
		const cache = readSheetSyncCache(sheetSyncCachePath);
		cache.entries[sheetId] = {modifiedTime: sheetDriveModifiedTime};
		writeSheetSyncCache(sheetSyncCachePath, cache);
		console.log(`シートの modifiedTime をキャッシュ → ${sheetSyncCachePath}`);
	}

	console.log(
		"すべてのバッチ（TTS + 字幕 + レンダリング + メタデータ任意）が完了しました。",
	);
}

main().catch((err) => {
	const message = err instanceof Error ? err.message : String(err);
	console.error(`エラー: ${message}`);
	process.exitCode = 1;
});
