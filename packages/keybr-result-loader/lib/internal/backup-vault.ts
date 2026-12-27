import { keyboardProps } from "@keybr/keyboard";
import { Result } from "@keybr/result";
import {
  resultFromJson,
  type ResultJson,
  resultToJson,
} from "@keybr/result-io";
import { type Settings } from "@keybr/settings";

export const BACKUP_REMINDER_THRESHOLD = 50;

const LAST_EXPORTED_COUNT_KEY = "keybr.backup.lastExportedCount.v1";
const LAST_EXPORTED_AT_KEY = "keybr.backup.lastExportedAt.v1";
const REMINDER_DISMISSED_COUNT_KEY = "keybr.backup.reminderDismissedCount.v1";
const LAST_DESKTOP_MIRROR_AT_KEY = "keybr.backup.lastDesktopMirrorAt.v1";
const LAST_FILE_MIRROR_AT_KEY = "keybr.backup.lastFileMirrorAt.v1";
const RECOVERY_DISMISSED_AT_KEY = "keybr.backup.recoveryDismissedAt.v1";

const VAULT_DB_NAME = "keytrace-backup-vault";
const VAULT_STORE_NAME = "handles";
const AUTO_BACKUP_HANDLE_KEY = "auto-backup-file";

export type KeyTraceBackupFile = {
  readonly version: 2;
  readonly exportedAt: string;
  readonly results: readonly ResultJson[];
  readonly settings: Record<string, unknown>;
};

export type ParsedBackupPayload = {
  readonly exportedAt: string | null;
  readonly rawResults: readonly unknown[];
  readonly rawSettings: Record<string, unknown> | null;
};

type FileSystemWritableLike = {
  write: (data: string | Blob) => Promise<void>;
  close: () => Promise<void>;
};

type FileSystemFileHandleLike = {
  readonly name: string;
  createWritable: () => Promise<FileSystemWritableLike>;
  queryPermission?: (descriptor?: {
    readonly mode?: "read" | "readwrite";
  }) => Promise<"granted" | "denied" | "prompt">;
  requestPermission?: (descriptor?: {
    readonly mode?: "read" | "readwrite";
  }) => Promise<"granted" | "denied" | "prompt">;
};

export type BoundBackupFileInfo = {
  readonly name: string;
  readonly permission: "granted" | "prompt" | "denied";
};

export type StoragePersistenceState =
  "persisted" | "not-persisted" | "unsupported";

const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeBackupVault(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

export function buildBackupPayload(
  results: readonly Result[],
  settings: Settings,
): KeyTraceBackupFile {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    results: results.map(resultToJson),
    settings: settings.toJSON(),
  };
}

export function parseBackupPayload(
  parsed: unknown,
): ParsedBackupPayload | null {
  if (Array.isArray(parsed)) {
    return { exportedAt: null, rawResults: parsed, rawSettings: null };
  }
  if (!isPlainRecord(parsed)) {
    return null;
  }
  const hasResults = Array.isArray(parsed.results);
  const hasSettings = isPlainRecord(parsed.settings);
  if (!hasResults && !hasSettings) {
    return null;
  }
  return {
    exportedAt:
      typeof parsed.exportedAt === "string" && parsed.exportedAt
        ? parsed.exportedAt
        : null,
    rawResults: hasResults ? (parsed.results as readonly unknown[]) : [],
    rawSettings: hasSettings
      ? (parsed.settings as Record<string, unknown>)
      : null,
  };
}

export function resultDedupKey(result: Result): string {
  return `${result.layout.id}:${result.textType.id}:${result.timeStamp}:${result.length}`;
}

function parseVerboseResultItem(item: Record<string, unknown>): Result | null {
  const { layout, textType, timeStamp, length, time, errors, histogram } = item;
  if (
    typeof layout !== "string" ||
    typeof textType !== "string" ||
    !Array.isArray(histogram)
  ) {
    return null;
  }
  const ts =
    typeof timeStamp === "number"
      ? timeStamp
      : typeof timeStamp === "string"
        ? Date.parse(timeStamp)
        : NaN;
  if (
    !Number.isSafeInteger(ts) ||
    typeof length !== "number" ||
    typeof time !== "number" ||
    typeof errors !== "number"
  ) {
    return null;
  }
  const h: Record<number, { h: number; m: number; t: number }> = {};
  for (const sample of histogram) {
    if (!isPlainRecord(sample)) continue;
    const { codePoint, hitCount, missCount, timeToType } = sample;
    if (
      typeof codePoint === "number" &&
      typeof hitCount === "number" &&
      typeof missCount === "number" &&
      typeof timeToType === "number"
    ) {
      h[codePoint] = { h: hitCount, m: missCount, t: timeToType };
    }
  }
  return resultFromJson({
    l: layout,
    m: textType,
    ts,
    n: length,
    t: time,
    e: errors,
    h,
  });
}

export function mergeBackupResults(
  currentResults: readonly Result[],
  rawResults: readonly unknown[],
): {
  readonly imported: readonly Result[];
  readonly merged: readonly Result[];
} {
  const seen = new Set(currentResults.map(resultDedupKey));
  const imported: Result[] = [];
  for (const item of rawResults) {
    if (!isPlainRecord(item)) {
      continue;
    }
    const result =
      resultFromJson(item as ResultJson) ?? parseVerboseResultItem(item);
    if (result != null && Result.isValid(result)) {
      const key = resultDedupKey(result);
      if (!seen.has(key)) {
        seen.add(key);
        imported.push(result);
      }
    }
  }
  if (imported.length === 0) {
    return { imported, merged: currentResults };
  }
  const merged = [...currentResults, ...imported].sort(
    (a, b) => a.timeStamp - b.timeStamp,
  );
  return { imported, merged };
}

export function hasUserCustomSettings(settings: Settings): boolean {
  try {
    const raw = settings.toJSON();
    if (!isPlainRecord(raw)) {
      return false;
    }
    for (const [key, value] of Object.entries(raw)) {
      if (
        key === keyboardProps.zhCustomScheme.key &&
        (typeof value !== "string" || value.trim().length === 0)
      ) {
        continue;
      }
      if (value != null) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function readInt(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function readString(key: string): string | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw && raw.trim() ? raw : null;
  } catch {
    return null;
  }
}

function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage access errors.
  }
}

let persistRequested = false;

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    navigator.storage == null ||
    typeof navigator.storage.persist !== "function"
  ) {
    return false;
  }
  try {
    if (typeof navigator.storage.persisted === "function") {
      if (await navigator.storage.persisted()) {
        return true;
      }
    }
    if (persistRequested) {
      return false;
    }
    persistRequested = true;
    const granted = await navigator.storage.persist();
    emitChange();
    return granted;
  } catch {
    return false;
  }
}

export async function getStoragePersistenceState(): Promise<StoragePersistenceState> {
  if (
    typeof navigator === "undefined" ||
    navigator.storage == null ||
    typeof navigator.storage.persisted !== "function"
  ) {
    return "unsupported";
  }
  try {
    return (await navigator.storage.persisted())
      ? "persisted"
      : "not-persisted";
  } catch {
    return "unsupported";
  }
}

export function recordManualExport(resultCount: number): void {
  writeString(LAST_EXPORTED_COUNT_KEY, String(Math.max(0, resultCount)));
  writeString(LAST_EXPORTED_AT_KEY, new Date().toISOString());
  writeString(REMINDER_DISMISSED_COUNT_KEY, String(Math.max(0, resultCount)));
  emitChange();
}

export function dismissBackupReminder(resultCount: number): void {
  writeString(REMINDER_DISMISSED_COUNT_KEY, String(Math.max(0, resultCount)));
  emitChange();
}

export function getBackupReminderInfo(resultCount: number): {
  readonly shouldRemind: boolean;
  readonly unbackedCount: number;
  readonly lastExportedAt: string | null;
} {
  const lastExportedCount = readInt(LAST_EXPORTED_COUNT_KEY);
  const dismissedCount = readInt(REMINDER_DISMISSED_COUNT_KEY);
  const anchor = Math.max(lastExportedCount, dismissedCount);
  const unbackedCount = Math.max(0, resultCount - lastExportedCount);
  const sinceAnchor = Math.max(0, resultCount - anchor);
  return {
    shouldRemind:
      resultCount >= BACKUP_REMINDER_THRESHOLD &&
      sinceAnchor >= BACKUP_REMINDER_THRESHOLD,
    unbackedCount,
    lastExportedAt: readString(LAST_EXPORTED_AT_KEY),
  };
}

export function recordDesktopMirrorSuccess(): void {
  writeString(LAST_DESKTOP_MIRROR_AT_KEY, new Date().toISOString());
  emitChange();
}

export function recordFileMirrorSuccess(): void {
  writeString(LAST_FILE_MIRROR_AT_KEY, new Date().toISOString());
  emitChange();
}

export function getLastMirrorTimestamps(): {
  readonly desktopAt: string | null;
  readonly fileAt: string | null;
} {
  return {
    desktopAt: readString(LAST_DESKTOP_MIRROR_AT_KEY),
    fileAt: readString(LAST_FILE_MIRROR_AT_KEY),
  };
}

export function isRecoveryDismissedFor(exportedAt: string | null): boolean {
  const dismissed = readString(RECOVERY_DISMISSED_AT_KEY);
  if (!dismissed) return false;
  if (!exportedAt) return dismissed === "1";
  return dismissed === exportedAt;
}

export function dismissRecoveryBanner(exportedAt: string | null): void {
  writeString(RECOVERY_DISMISSED_AT_KEY, exportedAt || "1");
  emitChange();
}

export function isAutoBackupFileSupported(): boolean {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return false;
  }
  return (
    typeof (window as unknown as { showSaveFilePicker?: unknown })
      .showSaveFilePicker === "function"
  );
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(VAULT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
          db.createObjectStore(VAULT_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readStoredFileHandle(): Promise<FileSystemFileHandleLike | null> {
  const db = await openVaultDb();
  if (db == null) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, "readonly");
      const req = tx.objectStore(VAULT_STORE_NAME).get(AUTO_BACKUP_HANDLE_KEY);
      req.onsuccess = () => {
        db.close();
        const val = req.result as FileSystemFileHandleLike | undefined;
        resolve(val && typeof val.createWritable === "function" ? val : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeStoredFileHandle(
  handle: FileSystemFileHandleLike | null,
): Promise<void> {
  const db = await openVaultDb();
  if (db == null) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, "readwrite");
      const store = tx.objectStore(VAULT_STORE_NAME);
      if (handle == null) {
        store.delete(AUTO_BACKUP_HANDLE_KEY);
      } else {
        store.put(handle, AUTO_BACKUP_HANDLE_KEY);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function writeToHandle(
  handle: FileSystemFileHandleLike,
  payloadJson: string,
): Promise<boolean> {
  try {
    const writable = await handle.createWritable();
    await writable.write(payloadJson);
    await writable.close();
    recordFileMirrorSuccess();
    return true;
  } catch {
    return false;
  }
}

export async function getBoundBackupFileInfo(): Promise<BoundBackupFileInfo | null> {
  if (!isAutoBackupFileSupported()) {
    return null;
  }
  const handle = await readStoredFileHandle();
  if (handle == null) {
    return null;
  }
  let permission: "granted" | "prompt" | "denied" = "granted";
  try {
    if (typeof handle.queryPermission === "function") {
      permission = await handle.queryPermission({ mode: "readwrite" });
    }
  } catch {
    permission = "prompt";
  }
  return { name: handle.name || "keytrace-backup.json", permission };
}

export async function bindAutoBackupFile(payloadJson: string): Promise<
  | { readonly ok: true; readonly name: string }
  | {
      readonly ok: false;
      readonly cancelled?: boolean;
      readonly error?: string;
    }
> {
  if (!isAutoBackupFileSupported()) {
    return { ok: false, error: "unsupported" };
  }
  try {
    const picker = (
      window as unknown as {
        showSaveFilePicker: (
          options?: unknown,
        ) => Promise<FileSystemFileHandleLike>;
      }
    ).showSaveFilePicker;
    const handle = await picker({
      suggestedName: "keytrace-backup.json",
      types: [
        {
          description: "KeyTrace JSON Backup",
          accept: { "application/json": [".json"] },
        },
      ],
    });
    const wrote = await writeToHandle(handle, payloadJson);
    if (!wrote) {
      return { ok: false, error: "write_failed" };
    }
    await writeStoredFileHandle(handle);
    emitChange();
    return { ok: true, name: handle.name || "keytrace-backup.json" };
  } catch (err) {
    const name =
      err != null && typeof err === "object"
        ? String((err as { name?: unknown }).name ?? "")
        : "";
    if (name === "AbortError") {
      return { ok: false, cancelled: true };
    }
    return { ok: false, error: "picker_failed" };
  }
}

export async function writeBoundBackupFile(
  payloadJson: string,
  options?: { readonly requestPermission?: boolean },
): Promise<{ readonly ok: boolean; readonly needsPermission?: boolean }> {
  if (!isAutoBackupFileSupported()) {
    return { ok: false };
  }
  const handle = await readStoredFileHandle();
  if (handle == null) {
    return { ok: false };
  }
  try {
    if (typeof handle.queryPermission === "function") {
      let state = await handle.queryPermission({ mode: "readwrite" });
      if (state !== "granted") {
        if (
          options?.requestPermission === true &&
          typeof handle.requestPermission === "function"
        ) {
          state = await handle.requestPermission({ mode: "readwrite" });
        } else {
          return { ok: false, needsPermission: true };
        }
      }
      if (state !== "granted") {
        return { ok: false, needsPermission: true };
      }
    }
  } catch {
    return { ok: false, needsPermission: true };
  }
  const ok = await writeToHandle(handle, payloadJson);
  return { ok };
}

export async function unbindAutoBackupFile(): Promise<void> {
  await writeStoredFileHandle(null);
  emitChange();
}
