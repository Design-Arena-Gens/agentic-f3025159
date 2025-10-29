import { NextRequest, NextResponse } from "next/server";
import { Resolver } from "dns/promises";
import { performance } from "perf_hooks";

const TEST_HOSTNAME = "example.com";
const TIMEOUT_MS = 4000;

type IncomingTarget = {
  server?: string;
  label?: string;
};

type PingResult = {
  server: string;
  label: string | null;
  success: boolean;
  latencyMs: number | null;
  resolvedAddresses: string[];
  error?: string;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function pingServer(target: string, label?: string): Promise<PingResult> {
  const resolver = new Resolver();
  resolver.setServers([target]);

  const start = performance.now();
  const resolvePromise = resolver.resolve(TEST_HOSTNAME).catch((error) => {
    throw error;
  });

  let timeoutHandle: NodeJS.Timeout | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error("timeout"));
    }, TIMEOUT_MS);
  });

  try {
    const records = (await Promise.race([resolvePromise, timeoutPromise])) as
      | string[]
      | undefined;
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }

    const latency = performance.now() - start;
    return {
      server: target,
      label: label ?? null,
      success: true,
      latencyMs: Math.round(latency),
      resolvedAddresses: Array.isArray(records) ? records : [],
    };
  } catch (error) {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }

    return {
      server: target,
      label: label ?? null,
      success: false,
      latencyMs: null,
      resolvedAddresses: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function POST(request: NextRequest) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch (error) {
    return NextResponse.json(
      {
        error: "Invalid JSON payload",
        details: error instanceof Error ? error.message : String(error),
      },
      {
        status: 400,
        headers: { "cache-control": "no-store" },
      },
    );
  }

  const payloadObject =
    payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;

  const arrayCandidate = payloadObject?.targets;
  let targetsInput: IncomingTarget[] = [];

  if (Array.isArray(arrayCandidate)) {
    targetsInput = arrayCandidate.reduce<IncomingTarget[]>((acc, candidate) => {
      if (typeof candidate !== "object" || candidate === null) {
        return acc;
      }

      const candidateRecord = candidate as Record<string, unknown>;
      const serverValue = candidateRecord["server"];
      if (typeof serverValue !== "string" || serverValue.trim().length === 0) {
        return acc;
      }

      const labelValue = candidateRecord["label"];
      acc.push({
        server: serverValue,
        label: typeof labelValue === "string" ? labelValue : undefined,
      });
      return acc;
    }, []);
  } else if (
    payloadObject &&
    (typeof payloadObject["server"] === "string" ||
      typeof payloadObject["label"] === "string")
  ) {
    const serverValue = payloadObject["server"];
    if (typeof serverValue === "string" && serverValue.trim().length > 0) {
      targetsInput = [
        {
          server: serverValue,
          label:
            typeof payloadObject["label"] === "string"
              ? (payloadObject["label"] as string)
              : undefined,
        },
      ];
    }
  }

  const validTargets = targetsInput
    .map((target) => ({
      server: typeof target.server === "string" ? target.server.trim() : "",
      label:
        typeof target.label === "string" && target.label.trim().length > 0
          ? target.label.trim()
          : undefined,
    }))
    .filter((target) => target.server.length > 0);

  if (validTargets.length === 0) {
    return NextResponse.json(
      {
        error: "No DNS servers provided to ping",
      },
      {
        status: 400,
        headers: { "cache-control": "no-store" },
      },
    );
  }

  const results: PingResult[] = [];
  for (const target of validTargets) {
    const result = await pingServer(target.server, target.label);
    results.push(result);
  }

  return NextResponse.json(
    { results, testHostname: TEST_HOSTNAME, timeoutMs: TIMEOUT_MS },
    {
      headers: {
        "cache-control": "no-store, max-age=0",
      },
    },
  );
}

export async function GET() {
  return NextResponse.json(
    {
      message:
        "Use POST with a JSON payload: { targets: [{ server: '8.8.8.8', label: 'Google DNS' }, ...] }",
      testHostname: TEST_HOSTNAME,
      timeoutMs: TIMEOUT_MS,
    },
    {
      headers: {
        "cache-control": "no-store, max-age=0",
      },
    },
  );
}
