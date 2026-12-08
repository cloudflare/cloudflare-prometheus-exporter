import { parse, visit } from "graphql";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ErrorCode } from "../lib/errors";
import { CloudflareMetricsClient } from "./client";

function createClient(fetch: typeof globalThis.fetch): CloudflareMetricsClient {
	return new CloudflareMetricsClient({
		apiToken: "test-token",
		queryLimit: 100,
		scrapeDelaySeconds: 300,
		timeWindowSeconds: 60,
		fetch,
	});
}

const TRANSPORT_ZONE = {
	id: "zone-id",
	name: "example.com",
	status: "active",
	plan: { id: "paid", name: "Paid" },
	account: { id: "account-id", name: "Account" },
} as const;

const TRANSPORT_TIME_RANGE = {
	mintime: "2026-01-01T00:00:00Z",
	maxtime: "2026-01-01T00:01:00Z",
} as const;

function createTransportFetch(
	zone: Record<string, unknown>,
	onBody?: (body: { query: string }) => void,
): typeof globalThis.fetch {
	return async (input, init) => {
		const body = z
			.object({
				query: z.string(),
				variables: z.record(z.string(), z.unknown()),
			})
			.parse(await new Request(input, init).json());
		onBody?.(body);
		return Response.json({
			data: {
				viewer: {
					accounts: [{ zones: [{ zoneTag: "zone-id", ...zone }] }],
				},
			},
		});
	};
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

	it("parses the legacy load-balancer response when packed storage is disabled", async () => {
		const client = createClient(async (input, init) => {
			const body = z
				.object({ variables: z.object({ packed: z.boolean() }) })
				.parse(await new Request(input, init).json());
			expect(body.variables.packed).toBe(false);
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

	it("emits every transport metric family with converted labels and values", async () => {
		const client = createClient(
			createTransportFetch({
				protocolTraffic: [
					{
						count: 10,
						dimensions: {
							coloCode: "SJC",
							clientRequestHTTPProtocol: "HTTP/2",
						},
						sum: { edgeResponseBytes: 2048 },
					},
				],
				originTraffic: [
					{
						count: 4,
						dimensions: {
							coloCode: "SJC",
							originIP: "203.0.113.1",
							requestSource: "eyeball",
						},
						sum: { edgeRequestBytes: 512, edgeResponseBytes: 1024 },
					},
				],
				originTcpHandshakes: [
					{
						count: 2,
						dimensions: {
							coloCode: "SJC",
							originIP: "203.0.113.1",
							requestSource: "eyeball",
						},
						sum: { originTcpHandshakeDurationMs: 40 },
					},
				],
				originTlsHandshakes: [
					{
						count: 2,
						dimensions: {
							coloCode: "SJC",
							originIP: "203.0.113.1",
							requestSource: "eyeball",
						},
						sum: { originTlsHandshakeDurationMs: 100 },
					},
				],
				originTcpHandshakeQuantiles: [
					{
						count: 25,
						dimensions: { coloCode: "SJC" },
						quantiles: {
							originTcpHandshakeDurationMsP50: 36,
							originTcpHandshakeDurationMsP95: 253,
							originTcpHandshakeDurationMsP99: 302,
						},
					},
				],
				originTlsHandshakeQuantiles: [
					{
						count: 25,
						dimensions: { coloCode: "SJC" },
						quantiles: {
							originTlsHandshakeDurationMsP50: 60,
							originTlsHandshakeDurationMsP95: 120,
							originTlsHandshakeDurationMsP99: 240,
						},
					},
				],
				originFailures: [
					{
						count: 3,
						dimensions: {
							coloCode: "SJC",
							edgeResponseStatus: 521,
							originIP: "203.0.113.1",
							requestSource: "eyeball",
						},
					},
				],
			}),
		);

		const metrics = await client.getZoneMetrics(
			"transport-metrics",
			"account-id",
			["zone-id"],
			[TRANSPORT_ZONE],
			{},
			TRANSPORT_TIME_RANGE,
			undefined,
			undefined,
			false,
			false,
			{ includeOriginIp: true, quantileMinCount: 20 },
		);
		const byName = (name: string) =>
			metrics.find((metric) => metric.name === name);

		expect(byName("cloudflare_zone_transport_requests_total")?.values).toEqual([
			{
				labels: { zone: "example.com", colo: "SJC", protocol: "HTTP/2" },
				value: 10,
			},
		]);
		expect(
			byName("cloudflare_zone_transport_edge_response_bytes_total")?.values,
		).toEqual([
			{
				labels: { zone: "example.com", colo: "SJC", protocol: "HTTP/2" },
				value: 2048,
			},
		]);
		expect(byName("cloudflare_zone_origin_requests_total")?.values).toEqual([
			{
				labels: {
					zone: "example.com",
					colo: "SJC",
					request_source: "eyeball",
					origin_ip: "203.0.113.1",
				},
				value: 4,
			},
		]);
		expect(
			byName("cloudflare_zone_origin_edge_request_bytes_approx_total")
				?.values[0]?.value,
		).toBe(512);
		expect(
			byName("cloudflare_zone_origin_edge_response_bytes_approx_total")
				?.values[0]?.value,
		).toBe(1024);
		expect(
			byName("cloudflare_zone_origin_tcp_handshakes_total")?.values[0]?.value,
		).toBe(2);
		expect(
			byName("cloudflare_zone_origin_tcp_handshake_duration_seconds_total")
				?.values[0]?.value,
		).toBeCloseTo(0.04);
		expect(
			byName("cloudflare_zone_origin_tls_handshake_duration_seconds_total")
				?.values[0]?.value,
		).toBeCloseTo(0.1);
		expect(
			byName("cloudflare_zone_origin_tcp_handshake_p50_seconds")?.values[0],
		).toEqual({
			labels: { zone: "example.com", colo: "SJC" },
			value: 0.036,
		});
		expect(
			byName("cloudflare_zone_origin_tcp_handshake_p95_seconds")?.values[0]
				?.value,
		).toBeCloseTo(0.253);
		expect(
			byName("cloudflare_zone_origin_tcp_handshake_p99_seconds")?.values[0]
				?.value,
		).toBeCloseTo(0.302);
		expect(
			byName("cloudflare_zone_origin_tls_handshake_p50_seconds")?.values[0]
				?.value,
		).toBeCloseTo(0.06);
		expect(byName("cloudflare_zone_origin_failures_total")?.values).toEqual([
			{
				labels: {
					zone: "example.com",
					colo: "SJC",
					request_source: "eyeball",
					origin_ip: "203.0.113.1",
					status: "521",
					reason: "origin_refused",
				},
				value: 3,
			},
		]);
	});

	it("requests the no-origin-IP document and omits the label when disabled", async () => {
		let query = "";
		const client = createClient(
			createTransportFetch(
				{
					originTraffic: [
						{
							count: 4,
							dimensions: { coloCode: "SJC", requestSource: "eyeball" },
							sum: { edgeRequestBytes: 1, edgeResponseBytes: 2 },
						},
					],
				},
				(body) => {
					query = body.query;
				},
			),
		);

		const metrics = await client.getZoneMetrics(
			"transport-metrics",
			"account-id",
			["zone-id"],
			[TRANSPORT_ZONE],
			{},
			TRANSPORT_TIME_RANGE,
			undefined,
			undefined,
			false,
			false,
			{ includeOriginIp: false, quantileMinCount: 20 },
		);

		expect(query).toContain("TransportMetricsNoOriginIp");
		const labels = metrics.find(
			(metric) => metric.name === "cloudflare_zone_origin_requests_total",
		)?.values[0]?.labels;
		expect(labels).toEqual({
			zone: "example.com",
			colo: "SJC",
			request_source: "eyeball",
		});
		expect(labels).not.toHaveProperty("origin_ip");
	});

	it("emits no transport series for zero or null values", async () => {
		const client = createClient(
			createTransportFetch({
				protocolTraffic: [
					{
						count: 0,
						dimensions: {
							coloCode: "SJC",
							clientRequestHTTPProtocol: "HTTP/2",
						},
						sum: { edgeResponseBytes: 0 },
					},
				],
			}),
		);

		const metrics = await client.getZoneMetrics(
			"transport-metrics",
			"account-id",
			["zone-id"],
			[TRANSPORT_ZONE],
			{},
			TRANSPORT_TIME_RANGE,
			undefined,
			undefined,
			false,
			false,
			{ includeOriginIp: true, quantileMinCount: 20 },
		);

		expect(metrics).toEqual([]);
	});

	it("skips transport quantile groups below the minimum count", async () => {
		const client = createClient(
			createTransportFetch({
				originTcpHandshakeQuantiles: [
					{
						count: 5,
						dimensions: { coloCode: "SJC" },
						quantiles: {
							originTcpHandshakeDurationMsP50: 1,
							originTcpHandshakeDurationMsP95: 2,
							originTcpHandshakeDurationMsP99: 3,
						},
					},
					{
						count: 20,
						dimensions: { coloCode: "SFO" },
						quantiles: {
							originTcpHandshakeDurationMsP50: 10,
							originTcpHandshakeDurationMsP95: 20,
							originTcpHandshakeDurationMsP99: 30,
						},
					},
				],
			}),
		);

		const metrics = await client.getZoneMetrics(
			"transport-metrics",
			"account-id",
			["zone-id"],
			[TRANSPORT_ZONE],
			{},
			TRANSPORT_TIME_RANGE,
			undefined,
			undefined,
			false,
			false,
			{ includeOriginIp: true, quantileMinCount: 20 },
		);

		expect(
			metrics.find(
				(metric) =>
					metric.name === "cloudflare_zone_origin_tcp_handshake_p50_seconds",
			)?.values,
		).toEqual([{ labels: { zone: "example.com", colo: "SFO" }, value: 0.01 }]);
	});

	it("maps every failure status to a reason and unknown ones to other", async () => {
		const statuses = [499, 520, 521, 522, 523, 524, 525, 526, 599];
		const client = createClient(
			createTransportFetch({
				originFailures: statuses.map((status) => ({
					count: 1,
					dimensions: {
						coloCode: "SJC",
						edgeResponseStatus: status,
						originIP: "203.0.113.1",
						requestSource: "eyeball",
					},
				})),
			}),
		);

		const metrics = await client.getZoneMetrics(
			"transport-metrics",
			"account-id",
			["zone-id"],
			[TRANSPORT_ZONE],
			{},
			TRANSPORT_TIME_RANGE,
			undefined,
			undefined,
			false,
			false,
			{ includeOriginIp: true, quantileMinCount: 20 },
		);

		const reasons = metrics
			.find((metric) => metric.name === "cloudflare_zone_origin_failures_total")
			?.values.map((value) => value.labels.reason);
		expect(reasons).toEqual([
			"client_closed",
			"origin_unknown_error",
			"origin_refused",
			"origin_connect_timeout",
			"origin_unreachable",
			"origin_response_timeout",
			"origin_tls_handshake_failed",
			"origin_invalid_certificate",
			"other",
		]);
	});

	it("warns when a transport alias reaches the query limit", async () => {
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		try {
			const client = new CloudflareMetricsClient({
				apiToken: "test-token",
				queryLimit: 1,
				scrapeDelaySeconds: 300,
				timeWindowSeconds: 60,
				loggerConfig: { format: "json", level: "warn" },
				fetch: createTransportFetch({
					protocolTraffic: [
						{
							count: 1,
							dimensions: {
								coloCode: "SJC",
								clientRequestHTTPProtocol: "HTTP/1.1",
							},
							sum: { edgeResponseBytes: 1 },
						},
					],
				}),
			});

			await client.getZoneMetrics(
				"transport-metrics",
				"account-id",
				["zone-id"],
				[TRANSPORT_ZONE],
				{},
				TRANSPORT_TIME_RANGE,
				undefined,
				undefined,
				false,
				false,
				{ includeOriginIp: true, quantileMinCount: 20 },
			);

			const entries = logSpy.mock.calls.map(
				([line]) => JSON.parse(String(line)) as Record<string, unknown>,
			);
			expect(entries).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						msg: "Transport metrics may be truncated",
						alias: "protocolTraffic",
					}),
				]),
			);
		} finally {
			logSpy.mockRestore();
		}
	});

	it("throws a transport-metrics GraphQL error", async () => {
		const client = createClient(async () =>
			Response.json({ errors: [{ message: "boom" }] }),
		);

		await expect(
			client.getZoneMetrics(
				"transport-metrics",
				"account-id",
				["zone-id"],
				[TRANSPORT_ZONE],
				{},
				TRANSPORT_TIME_RANGE,
				undefined,
				undefined,
				false,
				false,
				{ includeOriginIp: true, quantileMinCount: 20 },
			),
		).rejects.toThrow(/GraphQL error \(transport-metrics\)/);
	});

	it("emits lb origin info with the origin address", async () => {
		const client = createClient(async (input) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			if (url.pathname.endsWith("/load_balancers")) {
				return Response.json({
					success: true,
					errors: [],
					messages: [],
					result: [{ id: "lb-1", name: "lb", default_pools: ["pool-1"] }],
					result_info: {
						page: 1,
						per_page: 20,
						count: 1,
						total_count: 1,
					},
				});
			}
			if (url.pathname.includes("/load_balancers/pools/pool-1")) {
				return Response.json({
					success: true,
					errors: [],
					messages: [],
					result: {
						id: "pool-1",
						name: "pool",
						enabled: true,
						origins: [
							{
								name: "origin",
								address: "203.0.113.1",
								enabled: true,
								weight: 0.5,
							},
						],
					},
				});
			}
			throw new Error(`unexpected request ${url.pathname}`);
		});

		const metrics = await client.getLbWeightMetricsForZone(TRANSPORT_ZONE);

		expect(
			metrics.find((metric) => metric.name === "cloudflare_zone_lb_origin_info")
				?.values,
		).toEqual([
			{
				labels: {
					zone: "example.com",
					lb_name: "lb",
					pool_name: "pool",
					origin_name: "origin",
					origin_address: "203.0.113.1",
				},
				value: 1,
			},
		]);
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
