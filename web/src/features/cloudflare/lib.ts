import type { CfSnap } from "@/api/generated/model";
import { formatDuration, formatNumber, t } from "@/strings";

const c = t.cloudflare;
export const EDITABLE = ["A", "AAAA", "CNAME", "TXT", "MX"] as const;
export type Editable = (typeof EDITABLE)[number];
export const PROXIABLE: ReadonlySet<string> = new Set(["A", "AAAA", "CNAME"]);
export const TTLS = [1, 60, 120, 300, 600, 1800, 3600, 7200, 18000, 43200, 86400] as const;
export const FILTERS = ["", "A", "AAAA", "CNAME", "TXT", "MX", "NS", "SRV", "CAA"] as const;
export const isEditable = (type: string): type is Editable =>
	(EDITABLE as readonly string[]).includes(type);

/** A record as the master compares it: every field present. */
export type Snap = {
	type: string;
	name: string;
	content: string;
	proxied: boolean;
	ttl: number;
	priority: number | null;
	comment: string;
};

export function snapOf(r: CfSnap): Snap {
	return {
		type: r.type,
		name: r.name,
		content: r.content,
		proxied: r.proxied ?? false,
		ttl: r.ttl ?? 1,
		priority: r.priority ?? null,
		comment: r.comment ?? "",
	};
}

/** The name Cloudflare stores: `@` is the zone, a short name gets the zone appended. */
export function fullName(name: string, zone: string): string {
	const n = name.trim().toLowerCase().replace(/\.$/, "");
	if (n === "" || n === "@") return zone;
	return n === zone || n.endsWith(`.${zone}`) ? n : `${n}.${zone}`;
}

export function shortName(name: string, zone: string): string {
	if (name === zone) return "@";
	return name.endsWith(`.${zone}`) ? name.slice(0, -(zone.length + 1)) : name;
}

const TTL_WORDS: Record<string, string> = c.ttls;
export const ttlLabel = (ttl: number) => TTL_WORDS[String(ttl)] ?? formatDuration(ttl);

export type Row = { field: string; before: string | null; after: string | null; changed: boolean };

function cells(s: Snap): [string, string][] {
	const f = c.change.fields;
	const out: [string, string][] = [
		[f.type, s.type],
		[f.name, s.name],
		[f.content, s.content],
		[f.proxied, PROXIABLE.has(s.type) ? (s.proxied ? c.proxied : c.direct) : t.common.none],
		[f.ttl, ttlLabel(s.ttl)],
	];
	if (s.type === "MX") out.push([f.priority, formatNumber(s.priority ?? 0)]);
	return out;
}

/** Field by field, the record now and as it will be; a missing side has no record. */
export function diff(before: Snap | null, after: Snap | null): Row[] {
	const b = new Map(before ? cells(before) : []);
	const a = new Map(after ? cells(after) : []);
	const fields = [...new Set([...b.keys(), ...a.keys()])];
	return fields.map((field) => {
		const was = b.get(field) ?? null;
		const will = a.get(field) ?? null;
		return { field, before: was, after: will, changed: was !== will };
	});
}
