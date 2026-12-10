import { describe, expect, it } from "vitest";
import { FREE_TIER_QUERIES } from "./queries";

describe("FREE_TIER_QUERIES", () => {
	it.each([
		"magic-transit",
		"magic-transit-slo",
		"magic-transit-traffic",
		"magic-firewall-samples",
		"network-analytics",
	] as const)("excludes paid dataset %s", (query) => {
		expect(FREE_TIER_QUERIES as readonly string[]).not.toContain(query);
	});
});
