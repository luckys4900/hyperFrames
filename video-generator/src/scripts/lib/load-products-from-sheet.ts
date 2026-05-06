/**
 * Google Sheets（Service Account）から商品一覧を読み込む。
 */
import * as fs from "node:fs";
import * as path from "node:path";

import {GoogleSpreadsheet} from "google-spreadsheet";
import {JWT} from "google-auth-library";

import type {Product} from "../../types/product";
import {assertProductShape, productFromFlatFields} from "./load-products";

const SCOPES = [
	"https://www.googleapis.com/auth/spreadsheets.readonly",
	"https://www.googleapis.com/auth/drive.metadata.readonly",
] as const;

export type ServiceAccountKeyJson = {
	client_email: string;
	private_key: string;
};

export function resolveServiceAccountKeyPath(): string {
	const fromEnv =
		process.env.GOOGLE_SERVICE_ACCOUNT_CREDENTIALS?.trim() ||
		process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
	if (!fromEnv) {
		throw new Error(
			"Service Account JSON のパスを環境変数で指定してください。" +
				" GOOGLE_SERVICE_ACCOUNT_CREDENTIALS または GOOGLE_APPLICATION_CREDENTIALS。",
		);
	}
	const abs = path.resolve(fromEnv);
	if (!fs.existsSync(abs)) {
		throw new Error(`認証 JSON が見つかりません: ${abs}`);
	}
	return abs;
}

export function createSheetsJwtFromKeyFile(keyFilePath: string): JWT {
	const raw = fs.readFileSync(keyFilePath, "utf8");
	const creds = JSON.parse(raw) as ServiceAccountKeyJson;
	if (!creds.client_email || !creds.private_key) {
		throw new Error(
			`Service Account JSON に client_email / private_key がありません: ${keyFilePath}`,
		);
	}
	return new JWT({
		email: creds.client_email,
		key: creds.private_key.replace(/\\n/g, "\n"),
		scopes: [...SCOPES],
	});
}

export async function fetchSpreadsheetModifiedTimeIso(
	spreadsheetId: string,
	jwt: JWT,
): Promise<string> {
	const doc = new GoogleSpreadsheet(spreadsheetId, jwt);
	const response = await doc.driveApi.get("", {
		searchParams: {
			fields: "modifiedTime",
		},
	});
	const json: unknown = await response.json();
	if (
		!json ||
		typeof json !== "object" ||
		!("modifiedTime" in json) ||
		typeof (json as {modifiedTime?: unknown}).modifiedTime !== "string"
	) {
		throw new Error(
			"Drive API から modifiedTime を取得できませんでした（権限または ID を確認）。",
		);
	}
	return (json as {modifiedTime: string}).modifiedTime;
}

export type SheetSyncCache = {
	entries: Record<string, {modifiedTime: string}>;
};

export function readSheetSyncCache(filePath: string): SheetSyncCache {
	if (!fs.existsSync(filePath)) {
		return {entries: {}};
	}
	try {
		const data: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
		const entries =
			data &&
			typeof data === "object" &&
			"entries" in data &&
			typeof (data as {entries?: unknown}).entries === "object" &&
			(data as {entries?: unknown}).entries !== null
				? (data as SheetSyncCache).entries
				: {};
		return {entries};
	} catch {
		return {entries: {}};
	}
}

export function writeSheetSyncCache(
	filePath: string,
	cache: SheetSyncCache,
): void {
	fs.mkdirSync(path.dirname(filePath), {recursive: true});
	fs.writeFileSync(filePath, JSON.stringify(cache, null, 2), "utf8");
}

export async function loadProductsFromGoogleSheet(options: {
	spreadsheetId: string;
	jwt: JWT;
	/** タブ名。未指定なら最初のシート */
	sheetTitle?: string | undefined;
}): Promise<Product[]> {
	const {spreadsheetId, jwt, sheetTitle} = options;
	const doc = new GoogleSpreadsheet(spreadsheetId, jwt);
	await doc.loadInfo();

	const sheet =
		sheetTitle !== undefined && sheetTitle.length > 0
			? doc.sheetsByTitle[sheetTitle]
			: doc.sheetsByIndex[0];
	if (
		sheetTitle !== undefined &&
		sheetTitle.length > 0 &&
		sheet === undefined
	) {
		const names = doc.sheetsByIndex.map((s) => s.title).join(", ");
		throw new Error(
			`シート "${sheetTitle}" が見つかりません（利用可能: ${names || "(なし)"}）。`,
		);
	}
	if (!sheet) {
		throw new Error("スプレッドシートにシートがありません。");
	}

	await sheet.loadHeaderRow(1);
	const rows = await sheet.getRows<
		Record<
			string,
			string | number | boolean | null | undefined | Date
		>
	>();

	const products: Product[] = [];
	let rowUi = 1;
	for (const row of rows) {
		rowUi++;
		const obj = row.toObject() as Record<string, unknown>;
		const normalized: Record<string, unknown> = {};
		for (const [rawKey, val] of Object.entries(obj)) {
			const key = rawKey.trim();
			if (!key || key.startsWith("_")) {
				continue;
			}
			let s: string;
			if (val === null || val === undefined) {
				s = "";
			} else if (typeof val === "string") {
				s = val;
			} else if (typeof val === "number" || typeof val === "boolean") {
				s = String(val);
			} else if (val instanceof Date) {
				s = val.toISOString();
			} else {
				s = String(val);
			}
			normalized[key] = s.trim();
		}

		const p = productFromFlatFields(normalized);
		if (!p.id) {
			continue;
		}
		try {
			assertProductShape(p);
			products.push(p);
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			throw new Error(`シート行 ${rowUi}（id="${p.id}"）: ${msg}`);
		}
	}

	return products;
}
