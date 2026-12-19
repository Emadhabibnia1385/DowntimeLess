import { describe, expect, it } from "vitest";
import type { PlaybookItem } from "@/api/generated/model";
import { filterGuides, fold, groupGuides, guideItems } from "./lib";

const pb = (
	code: string,
	theme: string,
	title_fa: string | null,
	meaning_fa = "",
): PlaybookItem => ({
	code,
	theme,
	title: code,
	summary_fa: "",
	detector: "live",
	title_fa,
	meaning_fa,
});

const items = guideItems([
	pb("disk", "host", "دیسک رو به پر شدن است", "درصد استفادهٔ دیسک بالاست"),
	pb("dnat_missing", "tunnel", "جدول یا قوانین DNAT از بین رفته", "جدول relay_dnat نیست"),
	pb("path_quality_low", "path", "کیفیت پایین کاربران واقعی از یک رله"),
	pb("quota_exhausted", "quota", null),
	pb("odd", "dns", "چیزی دیگر"),
]);

describe("guide list", () => {
	it("keeps only the playbooks that have a guide for people", () => {
		expect(items.map((i) => i.code)).toEqual(["disk", "dnat_missing", "path_quality_low", "odd"]);
	});

	it("finds by code, by words of the title and across Arabic letter forms", () => {
		expect(filterGuides(items, "DNAT").map((i) => i.code)).toEqual(["dnat_missing"]);
		expect(filterGuides(items, "path quality").map((i) => i.code)).toEqual(["path_quality_low"]);
		expect(filterGuides(items, "  ديسك ").map((i) => i.code)).toEqual(["disk"]);
		expect(filterGuides(items, "کیفیت رله").map((i) => i.code)).toEqual(["path_quality_low"]);
		expect(filterGuides(items, "")).toHaveLength(4);
		expect(filterGuides(items, "zzz")).toEqual([]);
		expect(fold("استفاده‌ی")).toBe("استفادهی");
	});

	it("groups by theme in a fixed order and puts unknown themes last", () => {
		expect(groupGuides(items).map((g) => [g.theme, g.items.length])).toEqual([
			["host", 1],
			["path", 1],
			["tunnel", 1],
			["other", 1],
		]);
	});
});
