import { graphql } from "./client";

export const HTTPMetricsQuery = graphql(`
  query HTTPMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequests1mGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            uniq {
              uniques
            }
            sum {
              browserMap {
                pageViews
                uaBrowserFamily
              }
              bytes
              cachedBytes
              cachedRequests
              contentTypeMap {
                bytes
                requests
                edgeResponseContentTypeName
              }
              countryMap {
                bytes
                clientCountryName
                requests
                threats
              }
              encryptedBytes
              encryptedRequests
              pageViews
              requests
              responseStatusMap {
                edgeResponseStatus
                requests
              }
              threatPathingMap {
                requests
                threatPathingName
              }
              threats
              clientHTTPVersionMap {
                clientHTTPProtocol
                requests
              }
              clientSSLMap {
                clientSSLProtocol
                requests
              }
              ipClassMap {
                ipType
                requests
              }
            }
            dimensions {
              datetime
            }
          }
          firewallEventsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            dimensions {
              action
              source
              ruleId
              clientRequestHTTPHost
              clientCountryName
              botScore
              botScoreSrcName
            }
          }
        }
      }
    }
  }
`);

export const HTTPMetricsQueryNoBots = graphql(`
  query HTTPMetricsNoBots(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequests1mGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            uniq {
              uniques
            }
            sum {
              browserMap {
                pageViews
                uaBrowserFamily
              }
              bytes
              cachedBytes
              cachedRequests
              contentTypeMap {
                bytes
                requests
                edgeResponseContentTypeName
              }
              countryMap {
                bytes
                clientCountryName
                requests
                threats
              }
              encryptedBytes
              encryptedRequests
              pageViews
              requests
              responseStatusMap {
                edgeResponseStatus
                requests
              }
              threatPathingMap {
                requests
                threatPathingName
              }
              threats
              clientHTTPVersionMap {
                clientHTTPProtocol
                requests
              }
              clientSSLMap {
                clientSSLProtocol
                requests
              }
              ipClassMap {
                ipType
                requests
              }
            }
            dimensions {
              datetime
            }
          }
          firewallEventsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            dimensions {
              action
              source
              ruleId
              clientRequestHTTPHost
              clientCountryName
            }
          }
        }
      }
    }
  }
`);

export const FirewallMetricsQuery = graphql(`
  query FirewallMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          firewallEventsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            dimensions {
              action
              source
              ruleId
              clientRequestHTTPHost
              clientCountryName
            }
          }
        }
      }
    }
  }
`);

export const HealthCheckMetricsQuery = graphql(`
  query HealthCheckMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          healthCheckEventsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            avg {
              rttMs
              timeToFirstByteMs
              tcpConnMs
              tlsHandshakeMs
            }
            dimensions {
              healthStatus
              originIP
              region
              fqdn
              failureReason
            }
          }
        }
      }
    }
  }
`);

export const AdaptiveMetricsQuery = graphql(`
  query AdaptiveMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            limit: $limit
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              cacheStatus_notin: ["hit"]
              originResponseStatus_in: [
                400
                404
                500
                502
                503
                504
                522
                523
                524
              ]
            }
          ) {
            count
            dimensions {
              originResponseStatus
              clientCountryName
              clientRequestHTTPHost
            }
            avg {
              originResponseDurationMs
            }
          }
        }
      }
    }
  }
`);

export const EdgeCountryMetricsQuery = graphql(`
  query EdgeCountryMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsEdgeCountryHost: httpRequestsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            dimensions {
              edgeResponseStatus
              clientCountryName
              clientRequestHTTPHost
            }
          }
        }
      }
    }
  }
`);

export const ColoMetricsQuery = graphql(`
  query ColoMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            avg {
              sampleInterval
            }
            dimensions {
              clientRequestHTTPHost
              coloCode
              datetime
              originResponseStatus
            }
            sum {
              edgeResponseBytes
              visits
            }
          }
        }
      }
    }
  }
`);

export const ColoMetricsPackedStorageQuery = graphql(`
  query ColoMetricsPackedStorage(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            avg {
              sampleInterval
            }
            dimensions {
              clientRequestHTTPHost
              coloCode
            }
            sum {
              edgeResponseBytes
              visits
            }
          }
        }
      }
    }
  }
`);

export const ColoErrorMetricsQuery = graphql(`
  query ColoErrorMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            limit: $limit
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              edgeResponseStatus_geq: 400
            }
          ) {
            count
            dimensions {
              clientRequestHTTPHost
              coloCode
              edgeResponseStatus
            }
            sum {
              edgeResponseBytes
              visits
            }
          }
        }
      }
    }
  }
`);

export const WorkerTotalsQuery = graphql(`
  query WorkerTotals(
    $accountID: string!
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        workersInvocationsAdaptive(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          dimensions {
            scriptName
            status
          }
          sum {
            requests
            errors
            duration
          }
          quantiles {
            cpuTimeP50
            cpuTimeP75
            cpuTimeP99
            cpuTimeP999
            durationP50
            durationP75
            durationP99
            durationP999
          }
        }
      }
    }
  }
`);

// Note: Cloudflare's accounts filter only supports single accountTag, not accountTag_in
// Use WorkerTotalsQuery for individual account queries

export const LoadBalancerMetricsQuery = graphql(`
  query LoadBalancerMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          loadBalancingRequestsAdaptiveGroups(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            count
            dimensions {
              lbName
              selectedPoolName
              selectedOriginName
              region
              proxied
              selectedPoolAvgRttMs
              selectedPoolHealthy
              steeringPolicy
              numberOriginsSelected
            }
          }
          loadBalancingRequestsAdaptive(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            lbName
            pools {
              id
              poolName
              healthy
              healthCheckEnabled
              avgRttMs
            }
          }
        }
      }
    }
  }
`);

// The Cloudflare GraphQL API rejects directives, so packed storage uses a
// separate query with one alias per metric family instead of @include/@skip.
export const LoadBalancerMetricsPackedStorageQuery = graphql(`
  query LoadBalancerMetricsPackedStorage(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          poolRequests: loadBalancingRequestsAdaptiveGroups(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            count
            dimensions {
              lbName
              selectedPoolName
              selectedOriginName
            }
          }
          poolRtt: loadBalancingRequestsAdaptiveGroups(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            count
            dimensions {
              lbName
              selectedPoolName
              selectedPoolAvgRttMs
            }
          }
          originsSelected: loadBalancingRequestsAdaptiveGroups(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            count
            dimensions {
              lbName
              selectedPoolName
              numberOriginsSelected
            }
          }
          steeringPolicies: loadBalancingRequestsAdaptiveGroups(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            count
            dimensions {
              lbName
              steeringPolicy
            }
          }
          loadBalancingRequestsAdaptive(
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
            limit: $limit
          ) {
            lbName
            pools {
              id
              poolName
              healthy
              healthCheckEnabled
              avgRttMs
            }
          }
        }
      }
    }
  }
`);

export const LogpushAccountMetricsQuery = graphql(`
  query LogpushAccountMetrics(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        logpushHealthAdaptiveGroups(
          filter: {
            datetime_geq: $mintime
            datetime_lt: $maxtime
            status_neq: 200
          }
          limit: $limit
        ) {
          count
          dimensions {
            jobId
            status
            destinationType
            datetime
            final
          }
        }
      }
    }
  }
`);

// Note: Cloudflare's accounts filter only supports single accountTag, not accountTag_in
// Use LogpushAccountMetricsQuery for individual account queries

export const LogpushZoneMetricsQuery = graphql(`
  query LogpushZoneMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          logpushHealthAdaptiveGroups(
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              status_neq: 200
            }
            limit: $limit
          ) {
            count
            dimensions {
              jobId
              status
              destinationType
              datetime
              final
            }
          }
        }
      }
    }
  }
`);

export const MagicTransitMetricsQuery = graphql(`
  query MagicTransitMetrics(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicTransitTunnelHealthChecksAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          count
          avg {
            tunnelState
          }
          dimensions {
            datetime
            edgeColoCity
            edgeColoCountry
            edgePopName
            remoteTunnelIPv4
            resultStatus
            siteName
            tunnelName
          }
        }
      }
    }
  }
`);

// Note: Cloudflare's accounts filter only supports single accountTag, not accountTag_in
// Use MagicTransitMetricsQuery for individual account queries

export const MagicTransitSLOMetricsQuery = graphql(`
  query MagicTransitSLOMetrics(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicTransitTunnelHealthCheckSLOsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          count
          avg {
            effectiveSlo
            slo
          }
          dimensions {
            tunnelName
            siteName
            status
          }
        }
      }
    }
  }
`);

export const MagicTransitTunnelTrafficQuery = graphql(`
  query MagicTransitTunnelTraffic(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicTransitTunnelTrafficAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            tunnelName
            direction
            onRamp
            offRamp
          }
        }
      }
    }
  }
`);

export const MagicFirewallSamplesQuery = graphql(`
  query MagicFirewallSamples(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicFirewallSamplesAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            ruleId
          }
        }
      }
    }
  }
`);

export const RequestMethodMetricsQuery = graphql(`
  query RequestMethodMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            dimensions {
              clientRequestHTTPMethodName
            }
          }
        }
      }
    }
  }
`);

export const OriginStatusMetricsQuery = graphql(`
  query OriginStatusMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            limit: $limit
            filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
          ) {
            count
            dimensions {
              originResponseStatus
              clientCountryName
              clientRequestHTTPHost
            }
          }
        }
      }
    }
  }
`);

export const HostnameHttpMetricsQuery = graphql(`
  query HostnameHttpMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
    $hosts: [string!]
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag

          hostRequests: httpRequestsAdaptiveGroups(
            limit: $limit
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              clientRequestHTTPHost_in: $hosts
            }
          ) {
            count
            dimensions {
              clientRequestHTTPHost
            }
          }

          hostStatus: httpRequestsAdaptiveGroups(
            limit: $limit
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              clientRequestHTTPHost_in: $hosts
            }
          ) {
            count
            dimensions {
              clientRequestHTTPHost
              edgeResponseStatus
            }
          }

          hostCache: httpRequestsAdaptiveGroups(
            limit: $limit
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              clientRequestHTTPHost_in: $hosts
            }
          ) {
            count
            dimensions {
              clientRequestHTTPHost
              cacheStatus
            }
          }

          hostLatency: httpRequestsAdaptiveGroups(
            limit: $limit
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              clientRequestHTTPHost_in: $hosts
            }
          ) {
            dimensions {
              clientRequestHTTPHost
            }
            avg {
              edgeTimeToFirstByteMs
              originResponseDurationMs
            }
            quantiles {
              edgeTimeToFirstByteMsP50
              edgeTimeToFirstByteMsP95
              originResponseDurationMsP50
              originResponseDurationMsP95
            }
          }
        }
      }
    }
  }
`);

export const CacheMissMetricsQuery = graphql(`
  query CacheMissMetrics(
    $accountID: string!
    $zoneIDs: [string!]
    $mintime: Time!
    $maxtime: Time!
    $limit: uint64!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        zones(filter: { zoneTag_in: $zoneIDs }) {
          zoneTag
          httpRequestsAdaptiveGroups(
            filter: {
              datetime_geq: $mintime
              datetime_lt: $maxtime
              cacheStatus: "miss"
            }
            limit: $limit
          ) {
            count
            avg {
              originResponseDurationMs
            }
            dimensions {
              clientCountryName
              clientRequestHTTPHost
            }
          }
        }
      }
    }
  }
`);

/**
 * Per-dataset network analytics queries (one GraphQL query per NAv2 dataset).
 *
 * These were previously a single combined query. Cloudflare's GraphQL API
 * null-bubbles a per-dataset authorization error ("does not have access to the
 * path") up to the nullable `viewer` field, so if an account is not entitled to
 * ANY one dataset (e.g. Advanced TCP/DNS Protection), the entire combined
 * response is nulled and every dataset is lost — including the ones the account
 * IS entitled to. Querying each dataset independently isolates the denial so
 * entitled datasets still return data.
 */
export const NetworkAnalyticsMagicTransitQuery = graphql(`
  query NetworkAnalyticsMagicTransit(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicTransitNetworkAnalyticsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            outcome
            direction
            ipProtocolName
            mitigationSystem
          }
        }
      }
    }
  }
`);

export const NetworkAnalyticsMagicFirewallQuery = graphql(`
  query NetworkAnalyticsMagicFirewall(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicFirewallNetworkAnalyticsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            outcome
            direction
            ipProtocolName
          }
        }
      }
    }
  }
`);

export const NetworkAnalyticsDosdQuery = graphql(`
  query NetworkAnalyticsDosd(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        dosdNetworkAnalyticsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            outcome
            direction
            ipProtocolName
            attackVector
          }
        }
      }
    }
  }
`);

export const NetworkAnalyticsIDPSQuery = graphql(`
  query NetworkAnalyticsIDPS(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        magicIDPSNetworkAnalyticsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            outcome
            direction
            ipProtocolName
          }
        }
      }
    }
  }
`);

export const NetworkAnalyticsTcpProtectionQuery = graphql(`
  query NetworkAnalyticsTcpProtection(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        advancedTcpProtectionNetworkAnalyticsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            outcome
            direction
            ipProtocolName
          }
        }
      }
    }
  }
`);

export const NetworkAnalyticsDnsProtectionQuery = graphql(`
  query NetworkAnalyticsDnsProtection(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        advancedDnsProtectionNetworkAnalyticsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          sum {
            bits
            packets
          }
          dimensions {
            outcome
            direction
            ipProtocolName
          }
        }
      }
    }
  }
`);

/**
 * Cloudflare Stream video playback metrics.
 * Groups minutes viewed by country and media type.
 * uid and creator are intentionally omitted (high cardinality).
 */
export const StreamVideoPlaybackQuery = graphql(`
  query StreamVideoPlayback(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        streamMinutesViewedAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          count
          sum {
            minutesViewed
          }
          dimensions {
            clientCountryName
            mediaType
          }
        }
      }
    }
  }
`);

/**
 * Cloudflare Stream live input (input stream) metrics.
 * Groups segment counts and bit rate by event code.
 * inputId is intentionally omitted (high cardinality).
 */
export const StreamLiveInputsQuery = graphql(`
  query StreamLiveInputs(
    $accountID: string!
    $limit: uint64!
    $mintime: Time!
    $maxtime: Time!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        liveInputEventsAdaptiveGroups(
          limit: $limit
          filter: { datetime_geq: $mintime, datetime_lt: $maxtime }
        ) {
          count
          avg {
            bitRate
            gopDuration
            uploadDurationRatio
          }
          dimensions {
            eventCode
          }
        }
      }
    }
  }
`);

export const TurnstileMetricsQuery = graphql(`
  query TurnstileMetrics(
    $accountID: string!
    $limit: uint64!
    $filter: AccountTurnstileAdaptiveGroupsFilter_InputObject!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountID }) {
        turnstileAdaptiveGroups(
          limit: $limit
          filter: $filter
          orderBy: [siteKey_ASC, action_ASC, eventType_ASC]
        ) {
          count
          dimensions {
            siteKey
            action
            eventType
          }
        }
      }
    }
  }
`);
