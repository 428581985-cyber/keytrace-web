import { test } from "node:test";
import { equal } from "rich-assert";
import {
  fetchKeyTraceSummary,
  fetchKeyTraceSyncData,
  probeKeyTraceBridge,
} from "./keytrace-bridge.ts";

test("discovers a secondary port, reuses unchanged days and falls back after disconnect", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  let online = true;
  let mtimeMs = 1;
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith("/_/")) return Response.json({ daysScanned: 42 });
    if (!online || !url.startsWith("http://127.0.0.1:18322/"))
      throw new Error("offline");
    if (url.endsWith("/health"))
      return Response.json({ ok: true, active: true });
    if (url.endsWith("/days"))
      return Response.json({ days: [{ date: "2026-12-20", mtimeMs }] });
    if (url.endsWith("/day/2026-12-20")) return new Response("");
    throw new Error(url);
  };
  try {
    equal((await probeKeyTraceBridge())?.port, 18322);
    equal((await fetchKeyTraceSummary(1))?.status.active, true);
    equal((await fetchKeyTraceSyncData({ sinceTs: 0 }))?.daysScanned, 1);
    equal(calls.filter((url) => url.includes("/day/")).length, 1);
    equal(calls.filter((url) => url.includes(":18321/")).length, 1);
    mtimeMs++;
    await fetchKeyTraceSummary(14);
    equal(calls.filter((url) => url.includes("/day/")).length, 2);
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
