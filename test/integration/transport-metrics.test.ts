/// <reference types="@cloudflare/vitest-plugin/types" />

import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { MetricExporter } from "../../src/durable-objects/MetricExporter";
import {
	createPaidZone,
	expectSuccessfulRefresh,
	initializeMetricExporter,
	mockBatchedZoneGroupsByAlias,
	setupGraphQLNetwork,
} from "./metric-exporter-helpers";
import {
	TRANSPORT_METRIC_SCENARIOS,
	type TransportMetricScenario,
} from "./scenarios";

const network = setupGraphQLNetwork();

const PROTOCOLS = ["HTTP/1.1", "HTTP/2"] as const;

function originIps(coloIndex: number, count: number): string[] {
	return Array.from(
		{ length: count },
		(_, index) => `203.0.113.${coloIndex * 10 + index + 1}`,
	);
}

function createGroups(scenario: TransportMetricScenario) {
	const { colosPerZone, protocolsPerColo, originIpsPerColo } = scenario.scale;
	const colos = Array.from(
		{ length: colosPerZone },
		(_, index) => `COLO-${index}`,
	);
	const protocols = PROTOCOLS.slice(0, protocolsPerColo);
	const trafficRows = (sum: Record<string, number>, count: number) =>
		colos.flatMap((colo, coloIndex) =>
			originIps(coloIndex, originIpsPerColo).map((ip) => ({
				dimensions: {
					coloCode: colo,
					originIP: ip,
					requestSource: "eyeball",
				},
				count,
				sum,
			})),
		);
	const quantileRows = (
		field: "originTcpHandshakeDurationMs" | "originTlsHandshakeDurationMs",
		p50: number,
		p95: number,
		p99: number,
	) =>
		colos.map((colo) => ({
			count: 25,
			dimensions: { coloCode: colo },
			quantiles: {
				[`${field}P50`]: p50,
				[`${field}P95`]: p95,
				[`${field}P99`]: p99,
			},
		}));

	return {
		protocolTraffic: colos.flatMap((colo) =>
			protocols.map((protocol) => ({
				dimensions: {
					coloCode: colo,
					clientRequestHTTPProtocol: protocol,
				},
				count: 10,
				sum: { edgeResponseBytes: 2048 },
			})),
		),
		originTraffic: trafficRows(
			{ edgeRequestBytes: 512, edgeResponseBytes: 1024 },
			4,
		),
		originTcpHandshakes: trafficRows({ originTcpHandshakeDurationMs: 40 }, 2),
		originTlsHandshakes: trafficRows({ originTlsHandshakeDurationMs: 100 }, 2),
		originTcpHandshakeQuantiles: quantileRows(
			"originTcpHandshakeDurationMs",
			36,
			253,
			302,
		),
		originTlsHandshakeQuantiles: quantileRows(
			"originTlsHandshakeDurationMs",
			60,
			120,
			240,
		),
		originFailures: colos.map((colo, coloIndex) => ({
			count: 3,
			dimensions: {
				coloCode: colo,
				edgeResponseStatus: 521,
				originIP: originIps(coloIndex, originIpsPerColo)[0] ?? "",
				requestSource: "eyeball",
			},
		})),
	};
}

function seriesCount(
	snapshot: Awaited<ReturnType<typeof expectSuccessfulRefresh>>,
	name: string,
): number {
	let total = 0;
	for (const zone of snapshot.zones) {
		for (const table of zone.families) {
			if (snapshot.families[table.family]?.name === name) {
				total += table.values.length;
			}
		}
	}
	return total;
}

function valueSum(
	snapshot: Awaited<ReturnType<typeof expectSuccessfulRefresh>>,
	name: string,
): number {
	let total = 0;
	for (const zone of snapshot.zones) {
		for (const table of zone.families) {
			if (snapshot.families[table.family]?.name === name) {
				total += table.values.reduce((sum, value) => sum + value, 0);
			}
		}
	}
	return total;
}

describe("transport-metrics Durable Object", () => {
	it.each(TRANSPORT_METRIC_SCENARIOS)("$name", async (scenario) => {
		const accountId = scenario.name.replaceAll(" ", "-");
		const zones = Array.from({ length: scenario.scale.zones }, (_, index) =>
			createPaidZone(accountId, `${accountId}-zone-${index}`),
		);
		const graphQLRequests = mockBatchedZoneGroupsByAlias(
			network,
			zones,
			createGroups(scenario),
		);
		const exporter = await initializeMetricExporter(
			accountId,
			"transport-metrics",
			zones,
		);
		const snapshot = await expectSuccessfulRefresh(exporter);

		expect(graphQLRequests()).toBe(Math.ceil(scenario.scale.zones / 10));

		const zoneCount = scenario.scale.zones;
		const perZoneRows = scenario.scale.colosPerZone;
		const perZoneOriginRows = perZoneRows * scenario.scale.originIpsPerColo;
		const perZoneProtocolRows = perZoneRows * scenario.scale.protocolsPerColo;

		expect(
			seriesCount(snapshot, "cloudflare_zone_transport_requests_total"),
		).toBe(zoneCount * perZoneProtocolRows);
		expect(
			seriesCount(
				snapshot,
				"cloudflare_zone_transport_edge_response_bytes_total",
			),
		).toBe(zoneCount * perZoneProtocolRows);
		for (const name of [
			"cloudflare_zone_origin_requests_total",
			"cloudflare_zone_origin_edge_request_bytes_approx_total",
			"cloudflare_zone_origin_edge_response_bytes_approx_total",
			"cloudflare_zone_origin_tcp_handshakes_total",
			"cloudflare_zone_origin_tcp_handshake_duration_seconds_total",
			"cloudflare_zone_origin_tls_handshakes_total",
			"cloudflare_zone_origin_tls_handshake_duration_seconds_total",
		]) {
			expect(seriesCount(snapshot, name), name).toBe(
				zoneCount * perZoneOriginRows,
			);
		}
		for (const name of [
			"cloudflare_zone_origin_tcp_handshake_p50_seconds",
			"cloudflare_zone_origin_tcp_handshake_p95_seconds",
			"cloudflare_zone_origin_tcp_handshake_p99_seconds",
			"cloudflare_zone_origin_tls_handshake_p50_seconds",
			"cloudflare_zone_origin_tls_handshake_p95_seconds",
			"cloudflare_zone_origin_tls_handshake_p99_seconds",
		]) {
			expect(seriesCount(snapshot, name), name).toBe(zoneCount * perZoneRows);
		}
		expect(seriesCount(snapshot, "cloudflare_zone_origin_failures_total")).toBe(
			zoneCount * perZoneRows,
		);

		// Counters accumulate across refreshes; gauges are replaced, not summed.
		await runInDurableObject(exporter, async (instance: MetricExporter) =>
			instance.alarm(),
		);
		const refreshed = await expectSuccessfulRefresh(exporter);
		expect(valueSum(refreshed, "cloudflare_zone_origin_requests_total")).toBe(
			2 * valueSum(snapshot, "cloudflare_zone_origin_requests_total"),
		);
		expect(
			valueSum(refreshed, "cloudflare_zone_origin_tcp_handshake_p50_seconds"),
		).toBe(
			valueSum(snapshot, "cloudflare_zone_origin_tcp_handshake_p50_seconds"),
		);
	});
});
