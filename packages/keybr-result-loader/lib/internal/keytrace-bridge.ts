import { useSyncExternalStore } from "react";
import {
  analyzeKeyTraceDashboard,
  analyzeKeyTraceSyncData,
  type KeyTraceDashboardData,
  type KeyTraceDayMeta,
  type KeyTraceDaySource,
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
};

const ports = [18321, 18322, 18323, 18324, 18325];
let port: number | null = null;
let failedPort: number | null = null;
let pending: Promise<KeyTraceBridgeHealth | null> | undefined;
const listeners = new Set<() => void>();
const texts = new Map<string, Promise<string>>();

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
      texts.clear();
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

function source(health: KeyTraceBridgeHealth): KeyTraceDaySource {
  const url = base(health.port);
  const keys = new Map<string, string>();
  return {
    isActiveOverride: () => health.active ?? null,
    async listDays() {
      const { days }: { days: KeyTraceDayMeta[] } = await request(
        url + "days",
        (r) => r.json(),
      );
      for (const { date, mtimeMs } of days) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
          throw new Error("Invalid bridge date");
        if (Number.isFinite(mtimeMs)) keys.set(date, date + ":" + mtimeMs);
      }
      const current = new Set(keys.values());
      for (const key of texts.keys()) if (!current.has(key)) texts.delete(key);
      return days;
    },
    readDayText(date) {
      const key = keys.get(date);
      const cached = key && texts.get(key);
      if (cached) return cached;
      const text = request(url + "day/" + date, (r) => r.text()).catch(
        (error) => {
          if (key) texts.delete(key);
          throw error;
        },
      );
      if (key) texts.set(key, text);
      return text;
    },
  };
}

async function load<T>(
  analyze: (source: KeyTraceDaySource) => Promise<T>,
  fallback: string,
): Promise<T | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const health = await probeKeyTraceBridge();
    if (!health) break;
    try {
      return await analyze(source(health));
    } catch {
      failedPort = health.port;
    }
  }
  try {
    return await request(fallback, (r) => r.json());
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
  return load(
    (s) => analyzeKeyTraceSyncData(s, { sinceTs, includeCommitKeys: migrate }),
    "/_/sync/keytrace?since=" +
      encodeURIComponent(String(sinceTs)) +
      (migrate ? "&migrate=1" : ""),
  );
}

export function fetchKeyTraceSummary(
  days: number,
): Promise<KeyTraceDashboardData | null> {
  return load(
    (s) => analyzeKeyTraceDashboard(s, { days }),
    "/_/keytrace/summary?days=" + days,
  );
}
