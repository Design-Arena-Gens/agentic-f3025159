"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type {
  IpDetails,
  PingResponse,
  PingResult,
  PingTarget,
} from "@/types/network";

const DNS_TARGETS: PingTarget[] = [
  {
    label: "Google DNS",
    server: "8.8.8.8",
    region: "Global Anycast",
    notes: "Primary resolver",
  },
  {
    label: "Cloudflare DNS",
    server: "1.1.1.1",
    region: "Global Anycast",
    notes: "Privacy-first resolver",
  },
  {
    label: "OpenDNS",
    server: "208.67.222.222",
    region: "North America",
    notes: "Cisco Umbrella network",
  },
  {
    label: "Quad9",
    server: "9.9.9.9",
    region: "Global Anycast",
    notes: "Threat-blocking resolver",
  },
];

type LoadingState = "idle" | "loading" | "error" | "success";

const formatLocation = (location: IpDetails["location"]) => {
  if (!location) return "Unknown";
  const segments = [location.city, location.region || location.regionCode, location.country]
    .filter(Boolean)
    .map((segment) => segment?.toString().trim())
    .filter((segment): segment is string => Boolean(segment && segment.length > 0));

  return segments.length > 0 ? segments.join(", ") : "Unknown";
};

const formatUtcOffset = (offsetSeconds: number | null | undefined) => {
  if (offsetSeconds === null || offsetSeconds === undefined) return "n/a";
  const totalMinutes = Math.round(offsetSeconds / 60);
  const sign = totalMinutes >= 0 ? "+" : "-";
  const absoluteMinutes = Math.abs(totalMinutes);
  const hours = Math.floor(absoluteMinutes / 60)
    .toString()
    .padStart(2, "0");
  const minutes = (absoluteMinutes % 60).toString().padStart(2, "0");
  return `UTC${sign}${hours}:${minutes}`;
};

const formatIsoDate = (iso: string | null | undefined) => {
  if (!iso) return "n/a";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "n/a";
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
};

const getNetworkProvider = (details: IpDetails | null) => {
  if (!details) return "Unknown";
  return (
    details.company?.name ??
    details.connection?.organization ??
    details.company?.domain ??
    details.connection?.domain ??
    "Unknown"
  );
};

const getVpnProviderName = (details: IpDetails | null) => {
  if (!details?.security?.is_vpn) return "No VPN detected";
  return (
    details.company?.name ??
    details.connection?.organization ??
    details.company?.domain ??
    details.connection?.domain ??
    "VPN provider unidentified"
  );
};

const determineConnectionType = (details: IpDetails | null) => {
  if (!details) return "Unknown";
  if (details.security?.is_vpn) return "VPN Tunnel";
  if (details.security?.is_proxy) return "Proxy";
  if (details.connection?.type) return details.connection.type;
  if (details.security?.is_cloud_provider) return "Cloud infrastructure";
  return "Direct";
};

const classifySecurityLevel = (details: IpDetails | null) => {
  if (!details?.security) return "Neutral";
  if (details.security.is_threat || details.security.is_attacker) return "High risk";
  if (details.security.is_vpn || details.security.is_proxy || details.security.is_cloud_provider) {
    return "Elevated";
  }
  return "Low risk";
};

const latencyColor = (latency: number | null) => {
  if (latency === null) return "bg-rose-500/15 text-rose-500";
  if (latency < 45) return "bg-emerald-500/15 text-emerald-500";
  if (latency < 90) return "bg-amber-500/15 text-amber-500";
  return "bg-rose-500/15 text-rose-500";
};

export default function Home() {
  const [ipDetails, setIpDetails] = useState<IpDetails | null>(null);
  const [ipState, setIpState] = useState<LoadingState>("idle");
  const [ipError, setIpError] = useState<string | null>(null);

  const [pingResults, setPingResults] = useState<PingResult[]>([]);
  const [pingState, setPingState] = useState<LoadingState>("idle");
  const [pingError, setPingError] = useState<string | null>(null);
  const [pingMeta, setPingMeta] = useState<{
    testHostname: string;
    timeoutMs: number;
  } | null>(null);

  const fetchIpInfo = useCallback(async () => {
    setIpState("loading");
    setIpError(null);
    try {
      const response = await fetch("/api/ipinfo", {
        cache: "no-store",
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || "Failed to load IP data");
      }
      const data = (await response.json()) as IpDetails;
      setIpDetails(data);
      setIpState("success");
    } catch (error) {
      setIpError(error instanceof Error ? error.message : String(error));
      setIpState("error");
    }
  }, []);

  const runPingDiagnostics = useCallback(async () => {
    setPingState("loading");
    setPingError(null);
    try {
      const response = await fetch("/api/ping", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ targets: DNS_TARGETS }),
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || "Failed to run ping diagnostics");
      }
      const data = (await response.json()) as PingResponse;
      setPingResults(data.results);
      setPingMeta({
        testHostname: data.testHostname,
        timeoutMs: data.timeoutMs,
      });
      setPingState("success");
    } catch (error) {
      setPingError(error instanceof Error ? error.message : String(error));
      setPingState("error");
    }
  }, []);

  useEffect(() => {
    fetchIpInfo();
    runPingDiagnostics();
  }, [fetchIpInfo, runPingDiagnostics]);

  const summary = useMemo(
    () => ({
      provider: getNetworkProvider(ipDetails),
      vpnProvider: getVpnProviderName(ipDetails),
      connectionType: determineConnectionType(ipDetails),
      securityLevel: classifySecurityLevel(ipDetails),
      location: formatLocation(ipDetails?.location ?? null),
    }),
    [ipDetails],
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        <header className="rounded-3xl border border-white/10 bg-white/10 p-8 shadow-2xl shadow-slate-900/40 backdrop-blur">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-3">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1 text-sm font-medium text-blue-100">
                Real-time device intelligence
              </span>
              <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
                Network Intelligence Dashboard
              </h1>
              <p className="max-w-2xl text-base text-slate-200/80">
                Observe your device&apos;s public footprint, providers, and routing context, plus
                benchmark latency to the world&apos;s most trusted DNS servers in a single glance.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={fetchIpInfo}
                className="inline-flex items-center justify-center rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-900 shadow-lg shadow-blue-500/30 transition hover:bg-blue-100"
                disabled={ipState === "loading"}
              >
                {ipState === "loading" ? "Refreshing IP data…" : "Refresh IP insights"}
              </button>
              <button
                type="button"
                onClick={runPingDiagnostics}
                className="inline-flex items-center justify-center rounded-full border border-white/40 px-5 py-2 text-sm font-semibold text-white transition hover:border-blue-200/60 hover:bg-blue-200/10"
                disabled={pingState === "loading"}
              >
                {pingState === "loading" ? "Pinging DNS network…" : "Re-run ping tests"}
              </button>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-3">
          <article className="group relative col-span-1 flex flex-col gap-4 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-blue-500/20 via-slate-900 to-slate-950 p-6 shadow-xl shadow-slate-950/40">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/30 via-transparent to-transparent opacity-70 transition group-hover:opacity-90" />
            <div className="relative flex h-full flex-col gap-4">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-blue-100/90">
                Current session
              </h2>
              {ipState === "loading" && (
                <div className="flex flex-1 flex-col justify-between gap-4">
                  <div className="h-9 w-40 animate-pulse rounded-full bg-white/20" />
                  <div className="space-y-3">
                    <div className="h-8 w-full animate-pulse rounded-xl bg-white/10" />
                    <div className="h-8 w-3/4 animate-pulse rounded-xl bg-white/10" />
                    <div className="h-8 w-2/3 animate-pulse rounded-xl bg-white/10" />
                  </div>
                </div>
              )}
              {ipState === "error" && (
                <div className="rounded-2xl border border-rose-400/40 bg-rose-900/30 p-4 text-sm text-rose-100">
                  {ipError ?? "Unable to load IP details"}
                </div>
              )}
              {ipState === "success" && ipDetails && (
                <div className="flex flex-1 flex-col justify-between gap-6">
                  <div className="space-y-2">
                    <p className="text-xs uppercase tracking-[0.3em] text-blue-100/70">
                      Public IP address
                    </p>
                    <p className="text-3xl font-semibold text-white">
                      {ipDetails.ip ?? "Unknown"}
                    </p>
                    <p className="text-sm text-blue-100/80">
                      Hostname: {ipDetails.hostname ?? "Not reported"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                    <dl className="space-y-3 text-sm">
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-blue-100/70">Network provider</dt>
                        <dd className="text-right text-white/90">{summary.provider}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-blue-100/70">Connection type</dt>
                        <dd className="text-right text-white/90">{summary.connectionType}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-blue-100/70">VPN Provider</dt>
                        <dd className="text-right text-white/90">{summary.vpnProvider}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              )}
            </div>
          </article>

          <article className="col-span-1 flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl shadow-slate-950/40 lg:col-span-2">
            <div>
              <h2 className="text-base font-semibold text-white">Deep session attributes</h2>
              <p className="text-sm text-slate-200/70">
                End-point, geolocation, and security telemetry drawn in real time from ipregistry.co.
              </p>
            </div>

            {ipState === "loading" && (
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="h-24 animate-pulse rounded-2xl bg-white/10" />
                ))}
              </div>
            )}

            {ipState === "error" && (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-900/30 p-4 text-sm text-rose-100">
                {ipError ?? "Unable to load IP details"}
              </div>
            )}

            {ipState === "success" && ipDetails && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <h3 className="text-sm font-semibold text-white/90">Location</h3>
                  <dl className="mt-3 space-y-2 text-sm text-slate-100/80">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Region</dt>
                      <dd className="text-right">{summary.location}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Postal</dt>
                      <dd className="text-right">{ipDetails.location?.postal ?? "n/a"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Coordinates</dt>
                      <dd className="text-right">
                        {ipDetails.location?.latitude && ipDetails.location?.longitude
                          ? `${ipDetails.location.latitude.toFixed(4)}, ${ipDetails.location.longitude.toFixed(4)}`
                          : "n/a"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Continent</dt>
                      <dd className="text-right">{ipDetails.location?.continent ?? "n/a"}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <h3 className="text-sm font-semibold text-white/90">Routing</h3>
                  <dl className="mt-3 space-y-2 text-sm text-slate-100/80">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">ASN</dt>
                      <dd className="text-right">{ipDetails.connection?.asn ?? "n/a"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Route</dt>
                      <dd className="text-right">{ipDetails.connection?.route ?? "n/a"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Organization</dt>
                      <dd className="text-right">{ipDetails.connection?.organization ?? "n/a"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Network domain</dt>
                      <dd className="text-right">{ipDetails.connection?.domain ?? "n/a"}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <h3 className="text-sm font-semibold text-white/90">Security posture</h3>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
                    <span className={`inline-flex items-center rounded-full px-3 py-1 ${summary.securityLevel === "High risk" ? "bg-rose-500/15 text-rose-300" : summary.securityLevel === "Elevated" ? "bg-amber-500/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300"}`}>
                      {summary.securityLevel}
                    </span>
                    {ipDetails.security?.is_vpn && (
                      <span className="inline-flex items-center rounded-full bg-blue-500/20 px-3 py-1 text-blue-100">
                        VPN tunnel detected
                      </span>
                    )}
                    {ipDetails.security?.is_proxy && (
                      <span className="inline-flex items-center rounded-full bg-purple-500/20 px-3 py-1 text-purple-100">
                        Proxy in path
                      </span>
                    )}
                    {ipDetails.security?.is_cloud_provider && (
                      <span className="inline-flex items-center rounded-full bg-amber-500/20 px-3 py-1 text-amber-100">
                        Cloud infrastructure
                      </span>
                    )}
                  </div>
                  <dl className="mt-4 space-y-2 text-sm text-slate-100/80">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">VPN Provider</dt>
                      <dd className="text-right">{summary.vpnProvider}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Threat flagged</dt>
                      <dd className="text-right">
                        {ipDetails.security?.is_threat || ipDetails.security?.is_attacker
                          ? "Yes"
                          : "No"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Anonymous network</dt>
                      <dd className="text-right">
                        {ipDetails.security?.is_anonymous ? "Yes" : "No"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <h3 className="text-sm font-semibold text-white/90">Time & meta</h3>
                  <dl className="mt-3 space-y-2 text-sm text-slate-100/80">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Time zone</dt>
                      <dd className="text-right">
                        {ipDetails.timeZone?.name ?? ipDetails.timeZone?.id ?? "n/a"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">UTC offset</dt>
                      <dd className="text-right">
                        {formatUtcOffset(ipDetails.timeZone?.offset ?? null)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Local time</dt>
                      <dd className="text-right">
                        {formatIsoDate(ipDetails.timeZone?.current_time ?? null)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-300/80">Resolved via</dt>
                      <dd className="text-right">
                        {ipDetails.meta.resolvedWithIp ?? "fallback"}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}
          </article>
        </section>

        <section className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl shadow-slate-950/40">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-baseline sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Anycast DNS latency diagnostics
              </h2>
              <p className="text-sm text-slate-200/70">
                Active ICMP is blocked in browsers, so we benchmark authoritative DNS resolvers using
                high-speed lookup tests to {pingMeta?.testHostname ?? "example.com"}.
              </p>
            </div>
            {pingMeta && (
              <p className="text-xs text-slate-300/60">
                Timeout threshold: {pingMeta.timeoutMs} ms
              </p>
            )}
          </div>

          {pingState === "loading" && (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {DNS_TARGETS.map((target) => (
                <div key={target.server} className="h-28 animate-pulse rounded-2xl bg-white/10" />
              ))}
            </div>
          )}

          {pingState === "error" && (
            <div className="mt-6 rounded-2xl border border-rose-400/40 bg-rose-900/30 p-4 text-sm text-rose-100">
              {pingError ?? "Ping diagnostics unavailable"}
            </div>
          )}

          {pingState === "success" && (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {DNS_TARGETS.map((target) => {
                const result = pingResults.find((item) => item.server === target.server);
                return (
                  <div
                    key={target.server}
                    className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white/90">{target.label}</h3>
                        <p className="text-xs text-slate-300/70">{target.server}</p>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${latencyColor(result?.latencyMs ?? null)}`}
                      >
                        {result?.latencyMs !== null && result?.latencyMs !== undefined
                          ? `${result.latencyMs} ms`
                          : result?.error === "timeout"
                            ? "Timed out"
                            : "No response"}
                      </span>
                    </div>
                    <dl className="space-y-2 text-xs text-slate-200/70">
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-300/80">Region</dt>
                        <dd className="text-right">{target.region ?? "Worldwide"}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-300/80">Notes</dt>
                        <dd className="text-right">{target.notes ?? ""}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-300/80">Status</dt>
                        <dd className="text-right">
                          {result?.success
                            ? "Healthy"
                            : result?.error === "timeout"
                              ? "Timeout"
                              : result?.error ?? "No response"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-300/80">Resolved IPs</dt>
                        <dd className="text-right">
                          {result?.resolvedAddresses?.length
                            ? result.resolvedAddresses.join(", ")
                            : "n/a"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <footer className="pb-4 text-center text-xs text-slate-400/60">
          Data sourced from ipregistry.co in real time. DNS metrics leverage Node.js resolvers inside a
          serverless runtime—latency values are indicative rather than ICMP-accurate.
        </footer>
      </div>
    </div>
  );
}
