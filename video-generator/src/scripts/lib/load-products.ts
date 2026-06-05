/**
 * CSV / JSON ローダー（batch-render / generate-speech で共有）。
 */
import * as fs from "node:fs";
import * as path from "node:path";

import Papa from "papaparse";

import {normalizeTemplateId} from "../../templates/templateIds";
import type {Product} from "../../types/product";

export function assertProductShape(p: Product): void {
	if (!p.id || !p.title || !p.description || !p.price || !p.imageUrl) {
		throw new Error(
			`不正な Product: id/title/description/price/imageUrl はすべて必須です。 id=${p.id}`,
		);
	}
	const t = p.templateId?.trim();
	if (t) {
		normalizeTemplateId(t);
	}
}

/**
 * CSV / スプレッドシート共通: フラットキーから Product を組み立てる。
 */
export function productFromFlatFields(row: Record<string, unknown>): Product {
	const templateRaw = row.templateId;
	const p: Product = {
		id: String(row.id ?? "").trim(),
		title: String(row.title ?? "").trim(),
		description: String(row.description ?? "").trim(),
		price: String(row.price ?? "").trim(),
		imageUrl: String(row.imageUrl ?? "").trim(),
		ttsText:
			row.ttsText !== undefined && row.ttsText !== null
				? String(row.ttsText).trim() || undefined
				: undefined,
		topLeftBadge:
			row.topLeftBadge !== undefined && row.topLeftBadge !== null
				? String(row.topLeftBadge).trim() || undefined
				: undefined,
		bottomRightBadge:
			row.bottomRightBadge !== undefined && row.bottomRightBadge !== null
				? String(row.bottomRightBadge).trim() || undefined
				: undefined,
		ctaText:
			row.ctaText !== undefined && row.ctaText !== null
				? String(row.ctaText).trim() || undefined
				: undefined,
		templateId:
			templateRaw !== undefined && templateRaw !== null
				? String(templateRaw).trim() || undefined
				: undefined,
	};
	return p;
}

function readJsonProducts(filePath: string): Product[] {
	const raw = fs.readFileSync(filePath, "utf8");
	const data: unknown = JSON.parse(raw);
	if (!Array.isArray(data)) {
		throw new Error("JSON は Product[] 形式の配列である必要があります。");
	}
	return data.map((item) => {
		const row = item as Record<string, unknown>;
		const p = productFromFlatFields(row);
		assertProductShape(p);
		return p;
	});
}

function readCsvProducts(filePath: string): Product[] {
	const raw = fs.readFileSync(filePath, "utf8");
	const parsed = Papa.parse<Record<string, string>>(raw, {
		header: true,
		skipEmptyLines: true,
		transformHeader: (h: string) => h.trim(),
	});
	if (parsed.errors.length > 0) {
		throw new Error(
			`CSV パースエラー: ${parsed.errors.map((e) => e.message).join(", ")}`,
		);
	}
	const required = ["id", "title", "description", "price", "imageUrl"] as const;
	return parsed.data.map((row, idx) => {
		const obj = productFromFlatFields(row as Record<string, unknown>);
		for (const key of required) {
			if (!obj[key]) {
				throw new Error(
					`CSV ${idx + 2} 行目: 必須列 "${key}" が空、または欠落しています。`,
				);
			}
		}
		assertProductShape(obj);
		return obj;
	});
}

export function loadProducts(filePath: string): Product[] {
	const ext = path.extname(filePath).toLowerCase();
	if (ext === ".json") {
		return readJsonProducts(filePath);
	}
	if (ext === ".csv") {
		return readCsvProducts(filePath);
	}
	throw new Error("サポートされる拡張子は .json または .csv のみです。");
}

export function findProductById(
	products: Product[],
	id: string,
): Product | undefined {
	return products.find((p) => p.id === id);
}
