import { describe, expect, it } from "vitest";
import { getSmithUserAgent } from "../src/utils/smith-user-agent.js";

describe("getSmithUserAgent", () => {
	it("formats the user agent expected by pi.dev", () => {
		const runtime = process.versions.bun ? `bun/${process.versions.bun}` : `node/${process.version}`;
		const userAgent = getSmithUserAgent("1.2.3");

		expect(userAgent).toBe(`smith/1.2.3 (${process.platform}; ${runtime}; ${process.arch})`);
		expect(userAgent).toMatch(/^smith\/[^\s()]+ \([^;()]+;\s*[^;()]+;\s*[^()]+\)$/);
	});
});
