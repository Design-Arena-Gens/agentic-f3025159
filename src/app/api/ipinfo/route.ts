import { NextRequest, NextResponse } from "next/server";

const API_ENDPOINT = "https://api.ipregistry.co";

type IpRegistryCompany = {
  name: string | null;
  domain: string | null;
  type: string | null;
};

type IpRegistryConnection = {
  asn: number | null;
  organization: string | null;
  route: string | null;
  domain: string | null;
  type: string | null;
};

type IpRegistrySecurity = {
  is_abuser: boolean;
  is_attacker: boolean;
  is_bogon: boolean;
  is_cloud_provider: boolean;
  is_proxy: boolean;
  is_relay: boolean;
  is_tor: boolean;
  is_tor_exit: boolean;
  is_vpn: boolean;
  is_anonymous: boolean;
  is_threat: boolean;
};

type IpRegistryLocation = {
  city: string | null;
  region: string | null;
  regionCode: string | null;
  country: string | null;
  countryCode: string | null;
  continent: string | null;
  latitude: number | null;
  longitude: number | null;
  postal: string | null;
};

type IpRegistryTimeZone = {
  id: string | null;
  name: string | null;
  abbreviation: string | null;
  offset: number | null;
  current_time: string | null;
  in_daylight_saving: boolean | null;
};

type IpRegistryUserAgent = {
  header: string | null;
  name: string | null;
  type: string | null;
  version: string | null;
  version_major: string | null;
  device?: {
    brand: string | null;
    name: string | null;
    type: string | null;
  } | null;
  engine?: {
    name: string | null;
    type: string | null;
    version: string | null;
    version_major: string | null;
  } | null;
  os?: {
    name: string | null;
    type: string | null;
    version: string | null;
  } | null;
};

type IpRegistryCurrency = {
  code: string | null;
  name: string | null;
  symbol: string | null;
};

type IpRegistryPayload = {
  ip: string | null;
  hostname: string | null;
  company?: IpRegistryCompany | null;
  connection?: IpRegistryConnection | null;
  security?: IpRegistrySecurity | null;
  location?: {
    city: string | null;
    region?: { code: string | null; name: string | null } | null;
    country?: { code: string | null; name: string | null } | null;
    continent?: { name: string | null } | null;
    postal: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  time_zone?: IpRegistryTimeZone | null;
  user_agent?: IpRegistryUserAgent | null;
  currency?: IpRegistryCurrency | null;
};

const FALLBACK_IP = "8.8.8.8";

function extractClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const [first] = forwardedFor.split(",");
    if (first && first.trim().length > 0) {
      return first.trim();
    }
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp && realIp.trim().length > 0) {
    return realIp.trim();
  }

  return null;
}

function normaliseIp(ip: string | null): string | null {
  if (!ip) return null;
  const lowered = ip.toLowerCase();
  if (lowered === "::1" || lowered.startsWith("127.")) {
    return null;
  }
  return ip;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const apiKey = process.env.IPREGISTRY_API_KEY ?? "tryout";

  const rawClientIp = extractClientIp(request);
  const clientIp = normaliseIp(rawClientIp);

  const url = new URL(API_ENDPOINT);
  if (clientIp) {
    url.pathname = `/${clientIp}`;
  } else {
    url.pathname = `/${FALLBACK_IP}`;
  }
  url.searchParams.set("key", apiKey);

  try {
    const response = await fetch(url.toString(), {
      headers: {
        "Accept": "application/json",
      },
      cache: "no-store",
      next: { revalidate: 0 },
    });

    if (!response.ok) {
      const text = await response.text();
      return NextResponse.json(
        { error: "Failed to fetch IP information", details: text },
        {
          status: response.status,
          headers: { "cache-control": "no-store" },
        },
      );
    }

    const payload = (await response.json()) as IpRegistryPayload;

    const location: IpRegistryLocation | null = payload.location
      ? {
          city: payload.location.city ?? null,
          region: payload.location.region?.name ?? null,
          regionCode: payload.location.region?.code ?? null,
          country: payload.location.country?.name ?? null,
          countryCode: payload.location.country?.code ?? null,
          continent: payload.location.continent?.name ?? null,
          latitude: payload.location.latitude ?? null,
          longitude: payload.location.longitude ?? null,
          postal: payload.location.postal ?? null,
        }
      : null;

    const connection: IpRegistryConnection | null = payload.connection
      ? {
          asn: payload.connection.asn ?? null,
          organization:
            payload.connection.organization ?? payload.connection.domain ?? null,
          route: payload.connection.route ?? null,
          domain: payload.connection.domain ?? null,
          type: payload.connection.type ?? null,
        }
      : null;

    const data = {
      ip: payload.ip ?? rawClientIp ?? null,
      hostname: payload.hostname ?? null,
      company: payload.company ?? null,
      connection,
      location,
      security: payload.security ?? null,
      timeZone: payload.time_zone ?? null,
      currency: payload.currency ?? null,
      userAgent: payload.user_agent ?? null,
      meta: {
        requestIp: rawClientIp ?? null,
        resolvedWithIp: clientIp ?? null,
        fallbackIp: clientIp ? null : FALLBACK_IP,
        source: "ipregistry.co",
      },
    };

    return NextResponse.json(data, {
      headers: {
        "cache-control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unexpected error while retrieving IP information",
        details: error instanceof Error ? error.message : String(error),
      },
      {
        status: 500,
        headers: { "cache-control": "no-store" },
      },
    );
  }
}
