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
  readonly webBackupSupported?: boolean;
  readonly hasWebBackup?: boolean;
};

const ports = [18321, 18322, 18323, 18324, 18325];
let port: number | null = null;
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

function canUseSameOriginFallback(): boolean {
  if (typeof window === "undefined" || !window.location) {
    return true;
  }
  const host = window.location.hostname;
  return host !== "app.keytrace.me" && host !== "keytrace.me";
}

async function discover() {
  const order =
    port == null ? ports : [port, ...ports.filter((p) => p !== port)];
  for (const p of order) {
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

// 零明文隐私架构：仅当本机桌面端支持 zero-plaintext（v0.6.0+）时请求 /v1/summary 与 /v1/sync，
// 绝不因老版本缺少接口而反复把连接状态重置为 offline 或向静态站发无效 /_/ 请求。
async function fetchBridgeOrFallback<T>(
  bridgePath: string,
  fallbackUrl: string,
): Promise<T | null> {
  const health = await probeKeyTraceBridge();
  if (health != null) {
    if (health.privacyMode !== "zero-plaintext") {
      return null;
    }
    try {
      return await request<T>(base(health.port) + bridgePath, (r) => r.json());
    } catch {
      return null;
    }
  }
  if (!canUseSameOriginFallback()) {
    return null;
  }
  try {
    const res = await request<Response>(fallbackUrl, async (r) => r);
    const ct = res.headers?.get?.("content-type") ?? "";
    if (ct && !ct.includes("json")) {
      return null;
    }
    return (await res.json()) as T;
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
    "since=" +
    encodeURIComponent(String(sinceTs)) +
    (migrate ? "&migrate=1" : "");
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

export async function saveDesktopWebBackup(
  payloadJson: string,
): Promise<boolean> {
  const health = await probeKeyTraceBridge();
  if (health == null || health.webBackupSupported !== true) {
    return false;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(base(health.port) + "web-backup", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: payloadJson,
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadDesktopWebBackup(): Promise<unknown | null> {
  const health = await probeKeyTraceBridge();
  if (
    health == null ||
    health.webBackupSupported !== true ||
    health.hasWebBackup !== true
  ) {
    return null;
  }
  try {
    return await request<unknown>(
      base(health.port) + "web-backup",
      (r) => r.json(),
      8000,
    );
  } catch {
    return null;
  }
}
