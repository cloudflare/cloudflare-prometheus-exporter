import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";
import { getEnvDefaults } from "./runtime-config";

function parseFlags(value: unknown) {
	const env = {
		EXCLUDE_HOST: value,
		CF_HTTP_STATUS_GROUP: value,
		DISABLE_UI: value,
		DISABLE_CONFIG_API: value,
	} as unknown as Env;
	const config = parseConfig(env);
	const defaults = getEnvDefaults(env);
	return [
		config.excludeHost,
		config.httpStatusGroup,
		config.disableUi,
		config.disableConfigApi,
		defaults.excludeHost,
		defaults.httpStatusGroup,
	];
}

describe("boolean environment variables", () => {
	it.each([
		false,
		undefined,
		"",
		"false",
		"False",
		" false ",
		"0",
		"no",
		"off",
	])("treats %j as false", (value) => {
		expect(new Set(parseFlags(value))).toEqual(new Set([false]));
	});

	it.each([
		true,
		"true",
		"TRUE",
		"1",
		"yes",
		"on",
	])("treats %j as true", (value) => {
		expect(new Set(parseFlags(value))).toEqual(new Set([true]));
	});
});
