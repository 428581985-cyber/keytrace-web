import { useSyncExternalStore } from "react";
import {
  type KeyTraceDashboardData,
  type KeyTraceSyncData,
} from "./keytrace-engine.ts";

export type KeyTraceBridgeHealth = {
  readonly port: number;
  readonly active?: boolean;
  readonly version?: string;
  readonly paused?: boolean;
  readonly todayDate?: string;
  readonly todayBytes?: number;
  readonly daysAvailable?: number;
  readonly lastEventTs?: number | null;
  readonly privacyMode?: string;
};

const ports = [18321, 18322, 18323, 18324, 18325];
let port: number | null = null;
let failedPort: number | null = null;
let pending: Promise<KeyTraceBridgeHealth | null> | undefined;
const listeners = new Set<() => void>();

async function request<T>(
  url: string,
  parse: (res: Response) => Promise<T>,
  timeout = 15000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    });
    if (!res.ok) throw new Error("KeyTrace HTTP " + res.status);
    return await parse(res);
  } finally {
    clearTimeout(timer);
  }
}

function base(p: number) {
  return "http://127.0.0.1:" + p + "/v1/";
}

async function discover() {
  const order =
    port == null ? ports : [port, ...ports.filter((p) => p !== port)];
  for (const p of order) {
    if (p === failedPort) continue;
    try {
      const data = await request(base(p) + "health", (res) => res.json(), 400);
      if (data?.ok === true || typeof data?.active === "boolean") {
        return { ...data, port: p } as KeyTraceBridgeHealth;
      }
    } catch {
      /* Try the next desktop port. */
    }
  }
  return null;
}

export function probeKeyTraceBridge(): Promise<KeyTraceBridgeHealth | null> {
  return (pending ??= discover().then((health) => {
    pending = undefined;
    failedPort = null;
    const next = health?.port ?? null;
    if (port !== next) {
      port = next;
      for (const notify of listeners) notify();
    }
    return health;
  }));
}

function refresh() {
  void probeKeyTraceBridge();
}
function poll() {
  if (!document.hidden) refresh();
}
let timer: number;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("focus", refresh);
    timer = window.setInterval(poll, 30000);
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    }
  };
}
export function useKeyTraceBridgeAvailable(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => port != null,
    () => false,
  );
}

// 零明文隐私架构：仅从本机桌面端读取脱敏聚合后的 /v1/summary 与 /v1/sync JSON，
// 绝不拉取原始事件流或任何打字明文；未连接桌面端时自动回退到同源接口（兼容本地开发服务）。
async function fetchBridgeOrFallback<T>(
  bridgePath: string,
  fallbackUrl: string,
): Promise<T | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const health = await probeKeyTraceBridge();
    if (!health) break;
    try {
      return await request<T>(base(health.port) + bridgePath, (r) => r.json());
    } catch {
      failedPort = health.port;
    }
  }
  try {
    return await request<T>(fallbackUrl, (r) => r.json());
  } catch {
    return null;
  }
}

export function fetchKeyTraceSyncData({
  sinceTs,
  migrate,
}: {
  sinceTs: number;
  migrate?: boolean;
}): Promise<KeyTraceSyncData | null> {
  const qs =
    "since=" + encodeURIComponent(String(sinceTs)) + (migrate ? "&migrate=1" : "");
  return fetchBridgeOrFallback<KeyTraceSyncData>(
    "sync?" + qs,
    "/_/sync/keytrace?" + qs,
  );
}

export function fetchKeyTraceSummary(
  days: number,
): Promise<KeyTraceDashboardData | null> {
  const safeDays = Math.max(1, Math.min(90, Math.floor(days || 14)));
  return fetchBridgeOrFallback<KeyTraceDashboardData>(
    "summary?days=" + safeDays,
    "/_/keytrace/summary?days=" + safeDays,
  );
}
