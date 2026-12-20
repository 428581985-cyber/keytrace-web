import { readdirSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  analyzeKeyTraceDashboard,
  analyzeKeyTraceSyncData,
  formatLocalDay,
  type KeyTraceDashboardData,
  type KeyTraceDaySource,
  type KeyTraceEnabledMode,
  type KeyTraceSyncData,
} from "@keybr/result-loader/keytrace-engine";
export * from "@keybr/result-loader/keytrace-engine";
const DAY_FILE_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl(\.gz)?$/;
type DayFileEntry = {
  readonly date: string;
  readonly path: string;
  readonly gzip: boolean;
};

export function getKeyTraceEnabledMode(
  raw: string | undefined = process.env.KEYTRACE_ENABLED,
): KeyTraceEnabledMode {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === "false") {
    return "false";
  }
  if (normalized === "true") {
    return "true";
  }
  return "auto";
}

export function isKeyTraceEnabled(): boolean {
  return getKeyTraceEnabledMode() !== "false";
}

function resolveEventsDir(eventsDir?: string): string {
  return (
    eventsDir ??
    (process.env.KEYTRACE_EVENTS_DIR || join(homedir(), ".keytrace", "events"))
  );
}

export function isKeyTraceAvailable(options?: {
  readonly eventsDir?: string;
}): boolean {
  const mode = getKeyTraceEnabledMode();
  if (mode === "false") {
    return false;
  }
  const eventsDir = resolveEventsDir(options?.eventsDir);
  let entries;
  try {
    entries = readdirSync(eventsDir, { withFileTypes: true });
  } catch {
    return false;
  }
  if (mode === "true") {
    return true;
  }
  return entries.some(
    (entry) =>
      (entry.isFile() || entry.isSymbolicLink()) &&
      DAY_FILE_RE.test(entry.name),
  );
}

export async function readKeyTraceSyncData(options?: {
  readonly eventsDir?: string;
  readonly sinceTs?: number;
  readonly includeCommitKeys?: boolean;
}): Promise<KeyTraceSyncData> {
  return analyzeKeyTraceSyncData(fileSource(options?.eventsDir), options);
}
export async function readKeyTraceDashboard(options?: {
  readonly eventsDir?: string;
  readonly days?: number;
}): Promise<KeyTraceDashboardData> {
  return analyzeKeyTraceDashboard(
    fileSource(options?.eventsDir, formatLocalDay()),
    options,
  );
}
function fileSource(eventsDir?: string, sizeDate?: string): KeyTraceDaySource {
  const groups = new Map<string, DayFileEntry[]>();
  return {
    async listDays() {
      const mode = getKeyTraceEnabledMode();
      if (mode === "false") return null;
      const { readable, dayGroups } = await scanDayFiles(
        resolveEventsDir(eventsDir),
      );
      if (!readable || (mode === "auto" && !dayGroups.length)) return null;
      return Promise.all(
        dayGroups.map(async ({ date, files }) => {
          groups.set(date, files);
          if (date !== sizeDate) return { date };
          let size = 0;
          for (const file of files) {
            try {
              size += (await stat(file.path)).size;
            } catch {
              /* File rotated. */
            }
          }
          return { date, size };
        }),
      );
    },
    async readDayText(date) {
      return (
        await Promise.all((groups.get(date) ?? []).map(readEventsFile))
      ).join("\n");
    },
  };
}
async function scanDayFiles(eventsDir: string): Promise<{
  readonly readable: boolean;
  readonly dayGroups: readonly {
    readonly date: string;
    readonly files: DayFileEntry[];
  }[];
}> {
  let entries;
  try {
    entries = await readdir(eventsDir, { withFileTypes: true });
  } catch {
    return { readable: false, dayGroups: [] };
  }

  const matched: DayFileEntry[] = [];
  for (const entry of entries) {
    if (!entry.isFile() && !entry.isSymbolicLink()) {
      continue;
    }
    const match = DAY_FILE_RE.exec(entry.name);
    if (match != null) {
      matched.push({
        date: match[1],
        path: join(eventsDir, entry.name),
        gzip: match[2] != null,
      });
    }
  }

  matched.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    return Number(b.gzip) - Number(a.gzip);
  });

  const groups: { date: string; files: DayFileEntry[] }[] = [];
  for (const file of matched) {
    const last = groups[groups.length - 1];
    if (last != null && last.date === file.date) {
      last.files.push(file);
    } else {
      groups.push({ date: file.date, files: [file] });
    }
  }
  return { readable: true, dayGroups: groups };
}

async function readEventsFile(file: DayFileEntry): Promise<string> {
  let content: string;
  try {
    if (file.gzip) {
      const compressed = await readFile(file.path);
      content = gunzipSync(compressed).toString("utf8");
    } else {
      content = await readFile(file.path, "utf8");
    }
  } catch {
    return "";
  }
  return content;
}
