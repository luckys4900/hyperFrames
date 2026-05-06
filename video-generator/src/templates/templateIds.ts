export const ALL_TEMPLATE_IDS = ["a", "b"] as const;

export type TemplateId = (typeof ALL_TEMPLATE_IDS)[number];

/** A/B とデータの別表記（simple/pop）を内部 ID に統一 */
export function normalizeTemplateId(value: string | undefined): TemplateId {
	const v = (value ?? "").toString().trim().toLowerCase();
	if (v === "templatea" || v === "simple" || v === "a") {
		return "a";
	}
	if (v === "templateb" || v === "pop" || v === "b") {
		return "b";
	}
	throw new Error(
		`不正な templateId: "${value}"。許可値: ${ALL_TEMPLATE_IDS.join(", ")}, simple, pop`,
	);
}

export function resolveTemplateIdsForProduct(
	templateId: string | undefined,
): TemplateId[] {
	const raw = templateId?.toString().trim();
	if (!raw) {
		return [...ALL_TEMPLATE_IDS];
	}
	return [normalizeTemplateId(raw)];
}
