export interface IpCompanyInfo {
  name: string | null;
  domain: string | null;
  type: string | null;
}

export interface IpConnectionInfo {
  asn: number | null;
  organization: string | null;
  route: string | null;
  domain: string | null;
  type: string | null;
}

export interface IpSecurityInfo {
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
}

export interface IpLocationInfo {
  city: string | null;
  region: string | null;
  regionCode: string | null;
  country: string | null;
  countryCode: string | null;
  continent: string | null;
  latitude: number | null;
  longitude: number | null;
  postal: string | null;
}

export interface IpTimeZoneInfo {
  id: string | null;
  name: string | null;
  abbreviation: string | null;
  offset: number | null;
  current_time: string | null;
  in_daylight_saving: boolean | null;
}

export interface IpCurrencyInfo {
  code: string | null;
  name: string | null;
  symbol: string | null;
}

export interface IpUserAgentInfo {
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
}

export interface IpDetails {
  ip: string | null;
  hostname: string | null;
  company: IpCompanyInfo | null | undefined;
  connection: IpConnectionInfo | null;
  location: IpLocationInfo | null;
  security: IpSecurityInfo | null | undefined;
  timeZone: IpTimeZoneInfo | null | undefined;
  currency: IpCurrencyInfo | null | undefined;
  userAgent: IpUserAgentInfo | null | undefined;
  meta: {
    requestIp: string | null;
    resolvedWithIp: string | null;
    fallbackIp: string | null;
    source: string;
  };
}

export interface PingTarget {
  label: string;
  server: string;
  region?: string;
  notes?: string;
}

export interface PingResult {
  server: string;
  label: string | null;
  success: boolean;
  latencyMs: number | null;
  resolvedAddresses: string[];
  error?: string;
}

export interface PingResponse {
  results: PingResult[];
  testHostname: string;
  timeoutMs: number;
}
