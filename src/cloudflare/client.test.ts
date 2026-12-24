import { type DocumentNode, parse, visit } from "graphql";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ErrorCode } from "../lib/errors";
import { CloudflareMetricsClient } from "./client";

function queryDirectives(query: DocumentNode): string[] {
	const directives: string[] = [];
	visit(query, {
		Directive(node) {
			directives.push(node.name.value);
		},
	});
	return directives;
}

function createClient(fetch: typeof globalThis.fetch): CloudflareMetricsClient {
	return new CloudflareMetricsClient({
		apiToken: "test-token",
		queryLimit: 100,
		scrapeDelaySeconds: 300,
		timeWindowSeconds: 60,
		fetch,
	});
}

describe("CloudflareMetricsClient", () => {
	it.each([
		false,
		true,
	])("keeps HTTP metrics grouped by datetime when packed storage=%s", async (packed) => {
		const client = createClient(async (input, init) => {
			const request = new Request(input, init);
			expect(request.headers.get("X-Rate-Limit-Type")).toBe("account-based");
			const body = z
				.object({
					query: z.string(),
					variables: z.object({
						accountID: z.string(),
						zoneIDs: z.array(z.string()),
					}),
				})
				.parse(await request.json());
			expect(body.variables).toEqual({
				accountID: "account-id",
				zoneIDs: ["zone-id"],
			});
			expect(body.query).toMatch(
				/accounts\s*\(filter:\s*\{accountTag:\s*\$accountID\}\)\s*\{\s*zones/,
			);
			expect(body.query).toContain("datetime");
			expect(body.query).not.toContain("@skip");
			return Response.json({
				data: {
					viewer: {
						accounts: [
							{
								zones: [
									{
										zoneTag: "zone-id",
										httpRequests1mGroups: [
											{
												dimensions: { datetime: "2026-01-01T00:00:00Z" },
												sum: { requests: 1 },
											},
											{
												dimensions: { datetime: "2026-01-01T00:01:00Z" },
												sum: { requests: 2 },
											},
										],
										firewallEventsAdaptiveGroups: [],
									},
								],
							},
						],
					},
				},
			});
		});

		const metrics = await client.getZoneMetrics(
			"http-metrics",
			"account-id",
			["zone-id"],
			[
				{
					id: "zone-id",
					name: "example.com",
					status: "active",
					plan: { id: "paid", name: "Paid" },
					account: { id: "account-id", name: "Account" },
				},
			],
			{},
			{
				mintime: "2026-01-01T00:00:00Z",
				maxtime: "2026-01-01T00:02:00Z",
			},
			undefined,
			undefined,
			false,
			packed,
		);

		expect(
			metrics.find((metric) => metric.name === "cloudflare_zone_requests_total")
				?.values,
		).toEqual([{ labels: { zone: "example.com" }, value: 1 }]);
	});

	it("keeps firewall events when a zone has no httpRequests1mGroups row", async () => {
		const client = createClient(async () =>
			Response.json({
				data: {
					viewer: {
						accounts: [
							{
								zones: [
									{
										zoneTag: "zone-id",
										httpRequests1mGroups: [],
										firewallEventsAdaptiveGroups: [
											{
												count: 3,
												dimensions: {
													action: "block",
													source: "waf",
													ruleId: "rule-id",
													clientRequestHTTPHost: "example.com",
													clientCountryName: "DE",
													botScore: 5,
													botScoreSrcName: "Heuristics",
												},
											},
										],
									},
								],
							},
						],
					},
				},
			}),
		);

		const metrics = await client.getZoneMetrics(
			"http-metrics",
			"account-id",
			["zone-id"],
			[
				{
					id: "zone-id",
					name: "example.com",
					status: "active",
					plan: { id: "paid", name: "Paid" },
					account: { id: "account-id", name: "Account" },
				},
			],
			{},
			{
				mintime: "2026-01-01T00:00:00.000Z",
				maxtime: "2026-01-01T00:01:00.000Z",
			},
		);

		const valuesOf = (name: string) =>
			metrics.find((metric) => metric.name === name)?.values;
		expect(valuesOf("cloudflare_zone_requests_total")).toBeUndefined();
		expect(valuesOf("cloudflare_zone_firewall_events_total")).toEqual([
			{
				labels: {
					zone: "example.com",
					action: "block",
					source: "waf",
					rule: "rule-id",
					host: "example.com",
					country: "DE",
				},
				value: 3,
			},
		]);
		expect(valuesOf("cloudflare_zone_firewall_bots_detected_total")).toEqual([
			{
				labels: {
					zone: "example.com",
					bot_score: "0-9",
					detection_source: "Heuristics",
				},
				value: 3,
			},
		]);
		expect(valuesOf("cloudflare_zone_bot_requests_by_country_total")).toEqual([
			{ labels: { zone: "example.com", country: "DE" }, value: 3 },
		]);
	});

	it("does not let the fallback entry hide an unhealthy pool", async () => {
		const client = createClient(async () =>
			Response.json({
				data: {
					viewer: {
						accounts: [
							{
								zones: [
									{
										zoneTag: "zone-id",
										loadBalancingRequestsAdaptiveGroups: [],
										loadBalancingRequestsAdaptive: [
											{
												lbName: "lb",
												pools: [
													{
														id: "pool-id",
														poolName: "pool",
														healthy: 0,
														healthCheckEnabled: 1,
														avgRttMs: 0,
													},
													{
														id: "fallback",
														poolName: "pool",
														healthy: 1,
														healthCheckEnabled: 0,
														avgRttMs: 0,
													},
												],
											},
										],
									},
								],
							},
						],
					},
				},
			}),
		);

		const metrics = await client.getZoneMetrics(
			"load-balancer-metrics",
			"account-id",
			["zone-id"],
			[
				{
					id: "zone-id",
					name: "example.com",
					status: "active",
					plan: { id: "paid", name: "Paid" },
					account: { id: "account-id", name: "Account" },
				},
			],
			{},
			{ mintime: "2026-01-01T00:00:00Z", maxtime: "2026-01-01T00:01:00Z" },
		);

		expect(
			metrics.find(
				(metric) => metric.name === "cloudflare_zone_pool_health_status",
			)?.values,
		).toEqual([
			{
				labels: { zone: "example.com", lb_name: "lb", pool_name: "pool" },
				value: 0,
			},
		]);
	});

	it("parses the legacy load-balancer response when packed storage is disabled", async () => {
		const client = createClient(async (input, init) => {
			const body = z
				.object({
					query: z.string(),
					variables: z.record(z.string(), z.unknown()),
				})
				.parse(await new Request(input, init).json());
			// The Cloudflare GraphQL API rejects directives
			// ("directives not supported").
			expect(queryDirectives(parse(body.query))).toEqual([]);
			expect(body.variables).not.toHaveProperty("packed");
			return Response.json({
				data: {
					viewer: {
						accounts: [
							{
								zones: [
									{
										zoneTag: "zone-id",
										loadBalancingRequestsAdaptiveGroups: [
											{
												count: 7,
												dimensions: {
													lbName: "lb",
													selectedPoolName: "pool",
													selectedOriginName: "origin",
													selectedPoolAvgRttMs: 250,
													numberOriginsSelected: 2,
													steeringPolicy: "dynamic_latency",
												},
											},
										],
										loadBalancingRequestsAdaptive: [],
									},
								],
							},
						],
					},
				},
			});
		});

		const metrics = await client.getZoneMetrics(
			"load-balancer-metrics",
			"account-id",
			["zone-id"],
			[
				{
					id: "zone-id",
					name: "example.com",
					status: "active",
					plan: { id: "paid", name: "Paid" },
					account: { id: "account-id", name: "Account" },
				},
			],
			{},
			{ mintime: "2026-01-01T00:00:00Z", maxtime: "2026-01-01T00:01:00Z" },
		);

		expect(metrics.map((metric) => metric.name)).toEqual([
			"cloudflare_zone_pool_requests_total",
			"cloudflare_zone_lb_pool_rtt_seconds",
			"cloudflare_zone_lb_steering_policy_info",
			"cloudflare_zone_lb_origins_selected_count",
		]);
	});

	it("parses the aliased load-balancer response when packed storage is enabled", async () => {
		const client = createClient(async (input, init) => {
			const body = z
				.object({
					query: z.string(),
					variables: z.record(z.string(), z.unknown()),
				})
				.parse(await new Request(input, init).json());
			expect(queryDirectives(parse(body.query))).toEqual([]);
			expect(body.variables).not.toHaveProperty("packed");
			return Response.json({
				data: {
					viewer: {
						accounts: [
							{
								zones: [
									{
										zoneTag: "zone-id",
										poolRequests: [
											{
												count: 7,
												dimensions: {
													lbName: "lb",
													selectedPoolName: "pool",
													selectedOriginName: "origin",
												},
											},
										],
										poolRtt: [
											{
												count: 7,
												dimensions: {
													lbName: "lb",
													selectedPoolName: "pool",
													selectedPoolAvgRttMs: 250,
												},
											},
										],
										originsSelected: [
											{
												count: 7,
												dimensions: {
													lbName: "lb",
													selectedPoolName: "pool",
													numberOriginsSelected: 2,
												},
											},
										],
										steeringPolicies: [
											{
												count: 7,
												dimensions: {
													lbName: "lb",
													steeringPolicy: "dynamic_latency",
												},
											},
										],
										loadBalancingRequestsAdaptive: [],
									},
								],
							},
						],
					},
				},
			});
		});

		const metrics = await client.getZoneMetrics(
			"load-balancer-metrics",
			"account-id",
			["zone-id"],
			[
				{
					id: "zone-id",
					name: "example.com",
					status: "active",
					plan: { id: "paid", name: "Paid" },
					account: { id: "account-id", name: "Account" },
				},
			],
			{},
			{ mintime: "2026-01-01T00:00:00Z", maxtime: "2026-01-01T00:01:00Z" },
			undefined,
			undefined,
			false,
			true,
		);

		expect(metrics.map((metric) => metric.name)).toEqual([
			"cloudflare_zone_pool_requests_total",
			"cloudflare_zone_lb_pool_rtt_seconds",
			"cloudflare_zone_lb_steering_policy_info",
			"cloudflare_zone_lb_origins_selected_count",
		]);
		expect(
			metrics.find(
				(metric) => metric.name === "cloudflare_zone_lb_pool_rtt_seconds",
			)?.values,
		).toEqual([
			{
				labels: { zone: "example.com", lb_name: "lb", pool_name: "pool" },
				value: 0.25,
			},
		]);
	});

	it("ships no GraphQL documents with directives", async () => {
		const queries = await import("./gql/queries");
		for (const [name, value] of Object.entries(queries)) {
			if (
				typeof value !== "object" ||
				value === null ||
				!("kind" in value) ||
				value.kind !== "Document"
			) {
				continue;
			}
			expect(queryDirectives(value as DocumentNode), name).toEqual([]);
		}
	});

	it.each([
		false,
		true,
	])("only removes unused colo dimensions when packed storage=%s", async (packed) => {
		const timeRange = {
			mintime: "2026-01-01T00:00:00.000Z",
			maxtime: "2026-01-01T00:01:00.000Z",
		};
		const fields: string[] = [];
		const client = createClient(async (input, init) => {
			const body = z
				.object({
					query: z.string(),
					variables: z.object({ mintime: z.string(), maxtime: z.string() }),
				})
				.parse(await new Request(input, init).json());
			expect(body.variables).toEqual(timeRange);
			visit(parse(body.query), {
				Field(node) {
					fields.push(node.name.value);
				},
			});
			return Response.json({ data: { viewer: { accounts: [] } } });
		});
		await client.getZoneMetrics(
			"colo-metrics",
			"account-id",
			["zone-id"],
			[],
			{},
			timeRange,
			undefined,
			undefined,
			false,
			packed,
		);
		expect(fields).toEqual(
			expect.arrayContaining([
				"zoneTag",
				"coloCode",
				"clientRequestHTTPHost",
				"count",
				"visits",
				"edgeResponseBytes",
			]),
		);
		expect(fields.includes("datetime")).toBe(!packed);
		expect(fields.includes("originResponseStatus")).toBe(!packed);
	});

	it.each([
		"worker-totals",
		"logpush-account",
		"magic-transit",
		"magic-transit-slo",
		"magic-transit-traffic",
		"magic-firewall-samples",
		"network-analytics",
		"stream-video-playback",
		"stream-live-inputs",
	] as const)("surfaces %s access denial instead of reporting an empty refresh", async (query) => {
		const fetch: typeof globalThis.fetch = async () =>
			new Response(
				JSON.stringify({
					errors: [
						{
							message: "account does not have access to the path",
							extensions: { code: "FORBIDDEN" },
						},
					],
				}),
				{ headers: { "content-type": "application/json" } },
			);
		const client = createClient(fetch);

		await expect(
			client.getAccountMetrics(query, "account-id", "Account", {
				mintime: "2026-01-01T00:00:00.000Z",
				maxtime: "2026-01-01T00:01:00.000Z",
			}),
		).rejects.toMatchObject({ code: ErrorCode.GRAPHQL_FIELD_ACCESS });
	});

	it("allows a successful query with no observations", async () => {
		const fetch: typeof globalThis.fetch = async () =>
			new Response(JSON.stringify({ data: { viewer: { accounts: [] } } }), {
				headers: { "content-type": "application/json" },
			});
		const client = createClient(fetch);

		await expect(
			client.getAccountMetrics("network-analytics", "account-id", "Account", {
				mintime: "2026-01-01T00:00:00.000Z",
				maxtime: "2026-01-01T00:01:00.000Z",
			}),
		).resolves.toEqual([]);
	});

	it("identifies SSL certificates by ID and sorted SANs", async () => {
		const fetch: typeof globalThis.fetch = async () =>
			new Response(
				JSON.stringify({
					success: true,
					errors: [],
					messages: [],
					result: [
						{
							id: "pack-id",
							type: "sni_custom",
							status: "active",
							primary_certificate: "certificate-id",
							hosts: ["example.com", "*.example.com"],
							certificates: [
								{
									id: "certificate-id",
									issuer: "Test CA",
									status: "active",
									expires_on: "2027-01-01T00:00:00.000Z",
									signature: "ECDSAWithSHA256",
								},
							],
						},
					],
				}),
				{ headers: { "content-type": "application/json" } },
			);
		const client = createClient(fetch);

		const metrics = await client.getSSLCertificateMetricsForZone({
			id: "zone-id",
			name: "example.com",
			status: "active",
			plan: { id: "paid", name: "Paid" },
			account: { id: "account-id", name: "Account" },
		});

		expect(metrics[0]?.values).toEqual([
			{
				labels: {
					zone: "example.com",
					certificate_id: "certificate-id",
					hosts: "*.example.com,example.com",
					signature_algorithm: "ECDSAWithSHA256",
					type: "sni_custom",
					issuer: "Test CA",
					status: "active",
				},
				value: 1798761600,
			},
		]);
	});

	it.each([
		{
			httpStatusGroup: false,
			expected: [
				{ labels: { status: "200", zone: "example.com" }, value: 3 },
				{ labels: { status: "204", zone: "example.com" }, value: 2 },
			],
		},
		{
			httpStatusGroup: true,
			expected: [{ labels: { status: "2xx", zone: "example.com" }, value: 5 }],
		},
	])("respects HTTP status grouping when set to $httpStatusGroup", async ({
		httpStatusGroup,
		expected,
	}) => {
		const fetch: typeof globalThis.fetch = async () =>
			new Response(
				JSON.stringify({
					data: {
						viewer: {
							accounts: [
								{
									zones: [
										{
											zoneTag: "zone-id",
											httpRequests1mGroups: [
												{
													sum: {
														requests: 5,
														responseStatusMap: [
															{ edgeResponseStatus: 200, requests: 3 },
															{ edgeResponseStatus: 204, requests: 2 },
														],
													},
												},
											],
											firewallEventsAdaptiveGroups: [],
										},
									],
								},
							],
						},
					},
				}),
				{ headers: { "content-type": "application/json" } },
			);
		const client = createClient(fetch);

		const metrics = await client.getZoneMetrics(
			"http-metrics",
			"account-id",
			["zone-id"],
			[
				{
					id: "zone-id",
					name: "example.com",
					status: "active",
					plan: { id: "paid", name: "Paid" },
					account: { id: "account-id", name: "Account" },
				},
			],
			{},
			{
				mintime: "2026-01-01T00:00:00.000Z",
				maxtime: "2026-01-01T00:01:00.000Z",
			},
			undefined,
			undefined,
			httpStatusGroup,
		);

		expect(
			metrics.find(
				(metric) => metric.name === "cloudflare_zone_requests_status_total",
			)?.values,
		).toEqual(expected);
	});

	it.each([
		"http-metrics",
		"adaptive-metrics",
		"edge-country-metrics",
		"colo-metrics",
		"colo-error-metrics",
		"request-method-metrics",
		"health-check-metrics",
		"load-balancer-metrics",
		"logpush-zone",
		"origin-status-metrics",
		"cache-miss-metrics",
		"hostname-http-metrics",
	] as const)("surfaces %s access denial for exporter backoff", async (query) => {
		const fetch: typeof globalThis.fetch = async () =>
			new Response(
				JSON.stringify({
					errors: [
						{
							message: "zone does not have access to the path",
							extensions: { code: "FORBIDDEN" },
						},
					],
				}),
				{ headers: { "content-type": "application/json" } },
			);
		const client = createClient(fetch);

		await expect(
			client.getZoneMetrics(
				query,
				"account-id",
				["zone-id"],
				[
					{
						id: "zone-id",
						name: "example.com",
						status: "active",
						plan: { id: "paid", name: "Paid" },
						account: { id: "account-id", name: "Account" },
					},
				],
				{},
				{
					mintime: "2026-01-01T00:00:00.000Z",
					maxtime: "2026-01-01T00:01:00.000Z",
				},
				query === "hostname-http-metrics"
					? new Set(["example.com"])
					: undefined,
			),
		).rejects.toMatchObject({ code: ErrorCode.GRAPHQL_FIELD_ACCESS });
	});
});
