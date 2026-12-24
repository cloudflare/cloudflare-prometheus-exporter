import { describe, expect, it } from "vitest";
import { unstable_readConfig } from "wrangler";

describe("wrangler.jsonc", () => {
	it("passes Wrangler validation as shipped", () => {
		const config = unstable_readConfig({ config: "wrangler.jsonc" });

		expect(config.kv_namespaces).toMatchObject([{ binding: "CONFIG_KV" }]);
	});
});
