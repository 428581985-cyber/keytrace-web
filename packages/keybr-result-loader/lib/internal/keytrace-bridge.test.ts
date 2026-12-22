import { test } from "node:test";
import { equal } from "rich-assert";
import {
  fetchKeyTraceSummary,
  fetchKeyTraceSyncData,
  probeKeyTraceBridge,
} from "./keytrace-bridge.ts";

test("discovers secondary port, calls zero-plaintext /v1/summary & /v1/sync, and falls back after disconnect", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  let online = true;
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith("/_/")) return Response.json({ daysScanned: 42 });
    if (!online || !url.startsWith("http://127.0.0.1:18322/"))
      throw new Error("offline");
    if (url.endsWith("/health"))
      return Response.json({
        ok: true,
        active: true,
        privacyMode: "zero-plaintext",
      });
    if (url.includes("/v1/summary?days="))
      return Response.json({
        status: { available: true, active: true },
        recentCommits: [],
        recentCorrections: [],
      });
    if (url.includes("/v1/sync?since="))
      return Response.json({
        available: true,
        syncVersion: 7,
        records: [],
        latestTs: 100,
        daysScanned: 3,
      });
    throw new Error(url);
  };
  try {
    const health = await probeKeyTraceBridge();
    equal(health?.port, 18322);
    equal(health?.privacyMode, "zero-plaintext");
    equal((await fetchKeyTraceSummary(14))?.status.active, true);
    equal((await fetchKeyTraceSyncData({ sinceTs: 0 }))?.daysScanned, 3);
    equal(calls.some((u) => u.includes("/v1/day")), false);
    online = false;
    equal(
      (await fetchKeyTraceSyncData({ sinceTs: 0, migrate: true }))?.daysScanned,
      42,
    );
    equal(calls.at(-1), "/_/sync/keytrace?since=0&migrate=1");
  } finally {
    globalThis.fetch = original;
  }
});
