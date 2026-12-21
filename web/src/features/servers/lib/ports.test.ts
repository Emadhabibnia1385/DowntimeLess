import { describe, expect, it } from "vitest";
import { parsePorts, SECRET_NOTE } from "./ports";

describe("ports and notes", () => {
	it("reads a list of ports and refuses anything else", () => {
		expect(parsePorts("19444, 19447 19444")).toEqual([19444, 19447]);
		expect(parsePorts("")).toEqual([]);
		expect(parsePorts("0")).toBeNull();
		expect(parsePorts("65536")).toBeNull();
		expect(parsePorts("19647;rm")).toBeNull();
		expect(parsePorts(Array.from({ length: 11 }, (_, i) => 1000 + i).join(","))).toBeNull();
	});

	it("knows a note that looks like a secret", () => {
		for (const secret of [
			"vless://abc@1.2.3.4:443",
			"password: x",
			"my token",
			"key=abc",
			"https://x/sub/abc",
			"QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0NTY3ODk=",
		]) {
			expect(SECRET_NOTE.test(secret)).toBe(true);
		}
		expect(SECRET_NOTE.test("تانل آلمان، پورت 19647")).toBe(false);
	});
});
