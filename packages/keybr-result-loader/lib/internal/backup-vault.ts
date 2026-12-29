import { keyboardProps } from "@keybr/keyboard";
import { Result } from "@keybr/result";
import {
  resultFromJson,
  type ResultJson,
  resultToJson,
} from "@keybr/result-io";
import { Settings } from "@keybr/settings";

export const BACKUP_REMINDER_THRESHOLD = 50;
export const BACKUP_ONBOARDING_THRESHOLD = 5;
export const DESKTOP_DOWNLOAD_DIRECT_URL = "https://keytrace.me/api/download";
export const DESKTOP_RELEASES_FALLBACK_URL =
  "https://github.com/428581985-cyber/keytrace/releases/latest";
export const BACKUP_JSON_FILENAME = "keytrace-backup.json";
export const BACKUP_PREV_FILENAME = "keytrace-backup.prev.json";
export const DESKTOP_PENDING_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;

const LAST_EXPORTED_COUNT_KEY = "keybr.backup.lastExportedCount.v1";
const LAST_EXPORTED_AT_KEY = "keybr.backup.lastExportedAt.v1";
const REMINDER_DISMISSED_COUNT_KEY = "keybr.backup.reminderDismissedCount.v1";
const LAST_DESKTOP_MIRROR_AT_KEY = "keybr.backup.lastDesktopMirrorAt.v1";
const LAST_FILE_MIRROR_AT_KEY = "keybr.backup.lastFileMirrorAt.v1";
const RECOVERY_DISMISSED_AT_KEY = "keybr.backup.recoveryDismissedAt.v1";
const ONBOARDING_STATUS_KEY = "keybr.backup.onboardingStatus.v1";
const BROWSER_ONLY_COUNT_KEY = "keybr.backup.browserOnlyCount.v1";
const DESKTOP_PENDING_AT_KEY = "keybr.backup.desktopPendingAt.v1";

const VAULT_DB_NAME = "keytrace-backup-vault";
const VAULT_STORE_NAME = "handles";
const AUTO_BACKUP_HANDLE_KEY = "auto-backup-dir";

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
  abort?: () => Promise<void>;
};

type FileSystemFileHandleLike = {
  getFile: () => Promise<{ text: () => Promise<string> }>;
  createWritable: () => Promise<FileSystemWritableLike>;
};

type FileSystemDirectoryHandleLike = {
  readonly kind: "directory";
  readonly name: string;
  getFileHandle: (
    name: string,
    options?: { readonly create?: boolean },
  ) => Promise<FileSystemFileHandleLike>;
  queryPermission: (descriptor: {
    readonly mode: "readwrite";
  }) => Promise<PermissionState>;
  requestPermission: (descriptor: {
    readonly mode: "readwrite";
  }) => Promise<PermissionState>;
};

export type BackupOs = "windows" | "macos" | "linux" | "mobile";
export type BackupEnvironment = {
  readonly os: BackupOs;
  readonly directoryPickerSupported: boolean;
};
export type BoundBackupFolderInfo = {
  readonly name: string;
  readonly permission: "granted" | "prompt" | "denied";
};
export type BackupWriteFailureReason =
  | "unsupported"
  | "no_folder"
  | "permission_prompt"
  | "permission_denied"
  | "folder_missing"
  | "drop_guard"
  | "write_failed";
export type BackupDropGuardInfo = {
  readonly diskResultCount: number;
  readonly localResultCount: number;
  readonly payload: ParsedBackupPayload;
};
export type BackupFolderWriteResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: BackupWriteFailureReason;
      readonly dropGuard?: BackupDropGuardInfo;
    };
export type BackupFolderBindResult =
  | {
      readonly ok: true;
      readonly name: string;
      readonly existingBackup: ParsedBackupPayload | null;
      readonly mergedResultCount: number;
    }
  | {
      readonly ok: false;
      readonly cancelled?: boolean;
      readonly error:
        | "unsupported"
        | "system_dir_blocked"
        | "incognito_blocked"
        | "permission_denied"
        | "write_failed"
        | "picker_failed";
    };
export type BackupOnboardingStatus =
  "unseen" | "browser_only" | "desktop_pending";
export type BackupVaultAlert =
  | null
  | { readonly type: "folder_missing"; readonly folderName: string }
  | { readonly type: "permission_denied"; readonly folderName: string }
  | ({
      readonly type: "drop_guard";
      readonly folderName: string;
    } & BackupDropGuardInfo);

/** Temporary profile UI compatibility; all operations use directory mode. */
export type BoundBackupFileInfo = BoundBackupFolderInfo;

export type StoragePersistenceState =
  "persisted" | "not-persisted" | "unsupported";

const listeners = new Set<() => void>();
const storageWindows = new WeakSet<Window>();

function listenForStorageChanges(): void {
  if (typeof window === "undefined" || storageWindows.has(window)) return;
  window.addEventListener("storage", (event) => {
    if (event.key == null || event.key.startsWith("keybr.backup.")) {
      emitChange();
    }
  });
  storageWindows.add(window);
}

listenForStorageChanges();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeBackupVault(listener: () => void): () => void {
  listenForStorageChanges();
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

export function getBackupReadmeSpec(locale: string): {
  readonly filename: string;
  readonly content: string;
} {
  if (locale.toLowerCase().startsWith("zh")) {
    return {
      filename: "备份说明-请勿误删.txt",
      content: `KeyTrace 本地备份说明

此目录保存 KeyTrace (app.keytrace.me) 的本地自动备份。请保留这些文件，以便在浏览器数据丢失后恢复。

${BACKUP_JSON_FILENAME}：最新备份，包含练习记录和设置。
${BACKUP_PREV_FILENAME}：上一次备份，仅在已有有效且非空的备份时生成。

恢复步骤：
1. 打开 https://app.keytrace.me/profile 。
2. 点击「导入数据」，选择此目录中的 ${BACKUP_JSON_FILENAME}。
3. 按页面提示完成导入。也可以在「本地防丢保护」中重新选择此文件夹，自动合并并恢复数据。
`,
    };
  }
  return {
    filename: "README-Backup-Do-Not-Delete.txt",
    content: `KeyTrace local backup guide

This directory holds local automatic backups for KeyTrace (app.keytrace.me). Keep these files for recovery if browser data is lost.

${BACKUP_JSON_FILENAME}: the latest backup, containing practice records and settings.
${BACKUP_PREV_FILENAME}: the previous backup, created only when a valid, non-empty backup already exists.

Recovery steps:
1. Open https://app.keytrace.me/profile .
2. Click "Import Data" and select ${BACKUP_JSON_FILENAME} in this directory.
3. Follow the page instructions to complete the import. Alternatively, select this folder again under "Local Anti-Loss Protection" to merge and restore data automatically.
`,
  };
}

export function isAutoBackupFolderSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof indexedDB !== "undefined" &&
    typeof (window as unknown as { showDirectoryPicker?: unknown })
      .showDirectoryPicker === "function"
  );
}

export function detectBackupEnvironment(): BackupEnvironment {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const os: BackupOs = /Android|iPhone|iPad|iPod/i.test(ua)
    ? "mobile"
    : /Windows/i.test(ua)
      ? "windows"
      : /Macintosh|Mac OS/i.test(ua)
        ? "macos"
        : "linux";
  return { os, directoryPickerSupported: isAutoBackupFolderSupported() };
}

export function getBackupOnboardingState(): {
  readonly status: BackupOnboardingStatus;
  readonly browserOnlyResultCount: number;
  readonly desktopDownloadStartedAt: number | null;
} {
  const stored = readString(ONBOARDING_STATUS_KEY);
  return {
    status:
      stored === "browser_only" || stored === "desktop_pending"
        ? stored
        : "unseen",
    browserOnlyResultCount: readInt(BROWSER_ONLY_COUNT_KEY),
    desktopDownloadStartedAt: readInt(DESKTOP_PENDING_AT_KEY) || null,
  };
}

export function acknowledgeBrowserOnlyBackup(resultCount: number): void {
  writeString(BROWSER_ONLY_COUNT_KEY, String(Math.max(0, resultCount)));
  writeString(ONBOARDING_STATUS_KEY, "browser_only");
  emitChange();
}

export function markDesktopDownloadStarted(): void {
  writeString(DESKTOP_PENDING_AT_KEY, String(Date.now()));
  writeString(ONBOARDING_STATUS_KEY, "desktop_pending");
  emitChange();
}

export function resetDesktopDownloadPending(): void {
  if (getBackupOnboardingState().status === "desktop_pending") {
    writeString(ONBOARDING_STATUS_KEY, "unseen");
  }
  writeString(DESKTOP_PENDING_AT_KEY, "0");
  emitChange();
}

export function shouldShowBackupOnboarding({
  resultCount,
  desktopBackupReady,
  desktopNeedsUpgrade,
  boundFolder,
  now = Date.now(),
}: {
  readonly resultCount: number;
  readonly desktopBackupReady: boolean;
  readonly desktopNeedsUpgrade: boolean;
  readonly boundFolder: BoundBackupFolderInfo | null;
  readonly now?: number;
}): boolean {
  if (
    resultCount < BACKUP_ONBOARDING_THRESHOLD ||
    desktopBackupReady ||
    desktopNeedsUpgrade ||
    boundFolder?.permission === "granted"
  )
    return false;
  const state = getBackupOnboardingState();
  if (state.status === "browser_only") return false;
  return (
    state.status !== "desktop_pending" ||
    state.desktopDownloadStartedAt == null ||
    now - state.desktopDownloadStartedAt >= DESKTOP_PENDING_COOLDOWN_MS
  );
}

let vaultAlert: BackupVaultAlert = null;

export function getBackupVaultAlert(): BackupVaultAlert {
  return vaultAlert;
}

function setBackupVaultAlert(alert: BackupVaultAlert): void {
  vaultAlert = alert;
  emitChange();
}

export function clearBackupVaultAlert(): void {
  setBackupVaultAlert(null);
}

function errorName(error: unknown): string {
  return isPlainRecord(error) ? String(error.name ?? "") : "";
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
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

async function readStoredFolderHandle(): Promise<FileSystemDirectoryHandleLike | null> {
  const db = await openVaultDb();
  if (db == null) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, "readonly");
      const req = tx.objectStore(VAULT_STORE_NAME).get(AUTO_BACKUP_HANDLE_KEY);
      req.onsuccess = () => {
        const value = req.result as FileSystemDirectoryHandleLike | undefined;
        resolve(
          value?.kind === "directory" &&
            typeof value.getFileHandle === "function"
            ? value
            : null,
        );
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeStoredFolderHandle(
  handle: FileSystemDirectoryHandleLike | null,
): Promise<void> {
  const db = await openVaultDb();
  if (db == null) throw new Error("Backup handle storage is unavailable");
  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, "readwrite");
      const store = tx.objectStore(VAULT_STORE_NAME);
      if (handle == null) store.delete(AUTO_BACKUP_HANDLE_KEY);
      else store.put(handle, AUTO_BACKUP_HANDLE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Backup handle storage failed"));
      };
    } catch (error) {
      db.close();
      reject(error);
    }
  });
}

async function readBackupText(
  handle: FileSystemDirectoryHandleLike,
): Promise<string | null> {
  let file;
  try {
    file = await handle.getFileHandle(BACKUP_JSON_FILENAME);
  } catch (error) {
    if (errorName(error) === "NotFoundError") return null;
    throw error;
  }
  return (await file.getFile()).text();
}

function parseBackupText(text: string | null): ParsedBackupPayload | null {
  if (text == null) return null;
  try {
    return parseBackupPayload(JSON.parse(text));
  } catch {
    return null;
  }
}

function isNonEmptyBackup(payload: ParsedBackupPayload | null): boolean {
  return (
    payload != null &&
    (payload.rawResults.length > 0 ||
      (payload.rawSettings != null &&
        Object.keys(payload.rawSettings).length > 0))
  );
}

async function writeDirectoryFile(
  handle: FileSystemDirectoryHandleLike,
  filename: string,
  text: string,
): Promise<void> {
  const file = await handle.getFileHandle(filename, { create: true });
  // File System Access commits the temporary file only when close() succeeds.
  const writable = await file.createWritable();
  try {
    await writable.write(text);
    await writable.close();
  } catch (error) {
    await writable.abort?.().catch(() => {});
    throw error;
  }
}

async function ensureBackupReadme(
  handle: FileSystemDirectoryHandleLike,
  locale: string,
): Promise<void> {
  const { filename, content } = getBackupReadmeSpec(locale);
  try {
    await handle.getFileHandle(filename);
    return;
  } catch (error) {
    if (errorName(error) !== "NotFoundError") throw error;
  }
  await writeDirectoryFile(handle, filename, content);
}

// Serialize this tab's read/guard/rotate/write sequences so mirrors cannot race.
let pendingFolderOperation: Promise<unknown> = Promise.resolve();
function withFolderLock<T>(operation: () => Promise<T>): Promise<T> {
  const next = pendingFolderOperation.then(operation);
  pendingFolderOperation = next.catch(() => {});
  return next;
}

export async function getBoundBackupFolderInfo(): Promise<BoundBackupFolderInfo | null> {
  const handle = await readStoredFolderHandle();
  if (handle == null) return null;
  let permission: PermissionState = "prompt";
  try {
    permission = await handle.queryPermission({ mode: "readwrite" });
  } catch {
    // An inaccessible permission state requires a user gesture to retry.
  }
  return { name: handle.name, permission };
}

export async function bindAutoBackupFolder(options: {
  readonly locale: string;
  readonly results: readonly Result[];
  readonly settings: Settings;
}): Promise<BackupFolderBindResult> {
  if (!isAutoBackupFolderSupported())
    return { ok: false, error: "unsupported" };
  let handle: FileSystemDirectoryHandleLike;
  try {
    handle = await (
      window as unknown as {
        showDirectoryPicker: (
          options: unknown,
        ) => Promise<FileSystemDirectoryHandleLike>;
      }
    ).showDirectoryPicker({
      id: "keytrace-backup-dir",
      startIn: "documents",
      mode: "readwrite",
    });
  } catch (error) {
    switch (errorName(error)) {
      case "AbortError":
        return { ok: false, cancelled: true, error: "picker_failed" };
      case "NotAllowedError":
        return { ok: false, error: "permission_denied" };
      case "SecurityError":
        return {
          ok: false,
          error: /system|sensitive|contains/i.test(
            isPlainRecord(error) ? String(error.message ?? "") : "",
          )
            ? "system_dir_blocked"
            : "incognito_blocked",
        };
      default:
        return { ok: false, error: "picker_failed" };
    }
  }
  return withFolderLock(async () => {
    try {
      const existingText = await readBackupText(handle);
      const existingBackup = parseBackupText(existingText);
      const mergedResults = mergeBackupResults(
        options.results,
        existingBackup?.rawResults ?? [],
      ).merged;
      const settings =
        !hasUserCustomSettings(options.settings) &&
        existingBackup?.rawSettings != null
          ? new Settings(existingBackup.rawSettings)
          : options.settings;
      const payloadJson = JSON.stringify(
        buildBackupPayload(mergedResults, settings),
        null,
        2,
      );
      if (isNonEmptyBackup(existingBackup)) {
        await writeDirectoryFile(handle, BACKUP_PREV_FILENAME, existingText!);
      }
      await writeDirectoryFile(handle, BACKUP_JSON_FILENAME, payloadJson);
      await ensureBackupReadme(handle, options.locale);
      await writeStoredFolderHandle(handle);
      clearBackupVaultAlert();
      recordFileMirrorSuccess();
      return {
        ok: true,
        name: handle.name,
        existingBackup,
        mergedResultCount: mergedResults.length,
      };
    } catch (error) {
      return {
        ok: false,
        error:
          errorName(error) === "NotAllowedError"
            ? "permission_denied"
            : "write_failed",
      };
    }
  });
}

export function writeBoundBackupFolder(
  payloadJson: string,
  options?: {
    readonly locale?: string;
    readonly requestPermission?: boolean;
    readonly forceOverwrite?: boolean;
  },
): Promise<BackupFolderWriteResult> {
  return withFolderLock(async () => {
    if (!isAutoBackupFolderSupported())
      return { ok: false, reason: "unsupported" };
    const handle = await readStoredFolderHandle();
    if (handle == null) return { ok: false, reason: "no_folder" };
    try {
      let permission = await handle.queryPermission({ mode: "readwrite" });
      if (permission === "prompt" && options?.requestPermission === true) {
        permission = await handle.requestPermission({ mode: "readwrite" });
      }
      if (permission === "denied") {
        setBackupVaultAlert({
          type: "permission_denied",
          folderName: handle.name,
        });
        return { ok: false, reason: "permission_denied" };
      }
      if (permission !== "granted")
        return { ok: false, reason: "permission_prompt" };
      const local = parseBackupText(payloadJson);
      // Reject malformed input before touching either backup generation.
      if (local == null) return { ok: false, reason: "write_failed" };
      const existingText = await readBackupText(handle);
      const existing = parseBackupText(existingText);
      const localResultCount = local.rawResults.length;
      if (
        options?.forceOverwrite !== true &&
        existing != null &&
        existing.rawResults.length > localResultCount
      ) {
        const dropGuard = {
          diskResultCount: existing.rawResults.length,
          localResultCount,
          payload: existing,
        };
        setBackupVaultAlert({
          type: "drop_guard",
          folderName: handle.name,
          ...dropGuard,
        });
        return { ok: false, reason: "drop_guard", dropGuard };
      }
      if (isNonEmptyBackup(existing)) {
        await writeDirectoryFile(handle, BACKUP_PREV_FILENAME, existingText!);
      }
      await writeDirectoryFile(handle, BACKUP_JSON_FILENAME, payloadJson);
      if (options?.locale != null)
        await ensureBackupReadme(handle, options.locale);
      clearBackupVaultAlert();
      recordFileMirrorSuccess();
      return { ok: true };
    } catch (error) {
      const name = errorName(error);
      if (name === "NotFoundError" || name === "NotAllowedError") {
        const reason =
          name === "NotFoundError" ? "folder_missing" : "permission_denied";
        setBackupVaultAlert({ type: reason, folderName: handle.name });
        return { ok: false, reason };
      }
      return { ok: false, reason: "write_failed" };
    }
  });
}

export function unbindAutoBackupFolder(): Promise<void> {
  return withFolderLock(async () => {
    await writeStoredFolderHandle(null);
    clearBackupVaultAlert();
  });
}
