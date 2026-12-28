import { useResults } from "@keybr/result";
import {
  bindAutoBackupFile,
  type BoundBackupFileInfo,
  buildBackupPayload,
  dismissBackupReminder,
  getBackupReminderInfo,
  getBoundBackupFileInfo,
  getLastMirrorTimestamps,
  getStoragePersistenceState,
  isAutoBackupFileSupported,
  type KeyTraceBackupFile,
  type KeyTraceBridgeHealth,
  mergeBackupResults,
  parseBackupPayload,
  probeKeyTraceBridge,
  recordManualExport,
  type StoragePersistenceState,
  subscribeBackupVault,
  unbindAutoBackupFile,
  writeBoundBackupFile,
} from "@keybr/result-loader";
import { Settings, useSettings } from "@keybr/settings";
import { Button, Field, FieldList, Icon } from "@keybr/widget";
import {
  mdiCheckCircleOutline,
  mdiDeleteForever,
  mdiDownload,
  mdiFolderSyncOutline,
  mdiShieldCheckOutline,
  mdiUpload,
} from "@mdi/js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";
import * as styles from "./FooterSection.module.less";

export { type KeyTraceBackupFile, parseBackupPayload };

function formatShortTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${m}-${d} ${hh}:${mm}`;
}

export function FooterSection() {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { results } = useResults();
  const { settings } = useSettings();
  const { handleDownloadData, handleImportData, handleResetData } =
    useCommands();

  const [, setVaultTick] = useState(0);
  const [persistState, setPersistState] =
    useState<StoragePersistenceState>("unsupported");
  const [desktopHealth, setDesktopHealth] =
    useState<KeyTraceBridgeHealth | null>(null);
  const [bridgeChecked, setBridgeChecked] = useState(false);
  const [boundFile, setBoundFile] = useState<BoundBackupFileInfo | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileStatusNote, setFileStatusNote] = useState<string | null>(null);

  const fileApiSupported = isAutoBackupFileSupported();

  const refreshVaultInfo = useCallback(() => {
    void getStoragePersistenceState().then(setPersistState);
    if (fileApiSupported) {
      void getBoundBackupFileInfo().then(setBoundFile);
    }
    void probeKeyTraceBridge()
      .then((health) => {
        setDesktopHealth(health);
        setBridgeChecked(true);
      })
      .catch(() => {
        setDesktopHealth(null);
        setBridgeChecked(true);
      });
  }, [fileApiSupported]);

  useEffect(() => {
    refreshVaultInfo();
    const unsub = subscribeBackupVault(() => {
      setVaultTick((t) => t + 1);
      if (fileApiSupported) {
        void getBoundBackupFileInfo().then(setBoundFile);
      }
    });
    return unsub;
  }, [refreshVaultInfo, fileApiSupported]);

  const reminder = getBackupReminderInfo(results.length);
  const mirrors = getLastMirrorTimestamps();
  const desktopConnected = desktopHealth != null;
  const desktopBackupReady = desktopHealth?.webBackupSupported === true;
  const desktopNeedsUpgrade = desktopConnected && !desktopBackupReady;
  const hasAutoMirror =
    desktopBackupReady ||
    (boundFile != null && boundFile.permission === "granted");
  const showManualReminder =
    bridgeChecked &&
    reminder.shouldRemind &&
    !hasAutoMirror &&
    !desktopNeedsUpgrade;
  const showDesktopUpgradeReminder =
    bridgeChecked &&
    reminder.shouldRemind &&
    desktopNeedsUpgrade &&
    !hasAutoMirror;
  const showFileRow =
    fileApiSupported &&
    (boundFile != null || (bridgeChecked && !desktopConnected));

  const handleBindFile = async () => {
    setFileBusy(true);
    setFileStatusNote(null);
    try {
      const payloadJson = JSON.stringify(
        buildBackupPayload(results, settings),
        null,
        2,
      );
      const res = await bindAutoBackupFile(payloadJson);
      if (res.ok) {
        setBoundFile({ name: res.name, permission: "granted" });
        setFileStatusNote(
          isZh
            ? `已绑定「${res.name}」，之后每次练习结束自动静默同步备份。`
            : `Bound "${res.name}" — backups will sync automatically after each lesson.`,
        );
      } else if (!res.cancelled) {
        setFileStatusNote(
          isZh
            ? "绑定备份文件失败，请确认该目录可写入后重试。"
            : "Failed to bind backup file — please check folder permissions.",
        );
      }
    } finally {
      setFileBusy(false);
    }
  };

  const handleSyncBoundFileNow = async () => {
    setFileBusy(true);
    setFileStatusNote(null);
    try {
      const payloadJson = JSON.stringify(
        buildBackupPayload(results, settings),
        null,
        2,
      );
      const res = await writeBoundBackupFile(payloadJson, {
        requestPermission: true,
      });
      if (res.ok) {
        if (boundFile != null) {
          setBoundFile({ ...boundFile, permission: "granted" });
        }
        setFileStatusNote(
          isZh ? "已立即写入最新备份。" : "Latest backup written successfully.",
        );
      } else {
        setFileStatusNote(
          isZh
            ? "未获得写入权限，请重新授权或重新绑定文件。"
            : "Write permission was not granted — please re-authorize or rebind.",
        );
      }
    } finally {
      setFileBusy(false);
    }
  };

  const handleUnbindFile = async () => {
    setFileBusy(true);
    setFileStatusNote(null);
    try {
      await unbindAutoBackupFile();
      setBoundFile(null);
      setFileStatusNote(
        isZh
          ? "已解除自动备份文件绑定（原有备份文件保留在你的硬盘中）。"
          : "Unbound auto-backup file (your existing file stays untouched on disk).",
      );
    } finally {
      setFileBusy(false);
    }
  };

  const desktopTime = formatShortTime(mirrors.desktopAt);
  const fileTime = formatShortTime(mirrors.fileAt);

  return (
    <div className={styles.wrapper}>
      {showManualReminder && (
        <div
          className={styles.reminderBar}
          data-backup-reminder="true"
          role="status"
        >
          <span>
            {isZh
              ? `自上次导出以来新增了 ${reminder.unbackedCount} 轮练习记录，建议下载一份 JSON 备份以防清理浏览器数据时丢失。`
              : `${reminder.unbackedCount} new lessons since your last export — download a JSON backup to prevent data loss if browser storage is cleared.`}
          </span>
          <div className={styles.reminderActions}>
            <button
              type="button"
              className={styles.inlinePrimaryBtn}
              onClick={handleDownloadData}
            >
              {isZh ? "立即下载备份" : "Download backup"}
            </button>
            <button
              type="button"
              className={styles.inlineMutedBtn}
              onClick={() => {
                dismissBackupReminder(results.length);
              }}
            >
              {isZh ? "稍后提醒" : "Dismiss"}
            </button>
          </div>
        </div>
      )}

      {showDesktopUpgradeReminder && (
        <div
          className={styles.reminderBar}
          data-desktop-upgrade-reminder="true"
          role="status"
        >
          <span>
            {isZh
              ? `已连接 KeyTrace 桌面端${desktopHealth?.version ? ` ${desktopHealth.version}` : ""}，升级至 v0.6.2+ 即可自动镜像备份练习记录到本机硬盘，无需手动导出。`
              : `KeyTrace Desktop${desktopHealth?.version ? ` ${desktopHealth.version}` : ""} is connected — upgrade to v0.6.2+ to enable automatic local disk backup mirroring.`}
          </span>
          <div className={styles.reminderActions}>
            <a
              className={styles.inlinePrimaryLink}
              href="https://github.com/428581985-cyber/keytrace/releases/latest"
              target="_blank"
              rel="noopener noreferrer"
            >
              {isZh ? "下载新版桌面端" : "Get latest desktop"}
            </a>
            <button
              type="button"
              className={styles.inlineMutedBtn}
              onClick={() => {
                dismissBackupReminder(results.length);
              }}
            >
              {isZh ? "稍后提醒" : "Dismiss"}
            </button>
          </div>
        </div>
      )}

      <FieldList>
        <Field>
          <Button
            size={16}
            icon={<Icon shape={mdiDownload} />}
            label={formatMessage({
              id: "t_Download_data",
              defaultMessage: "Download data",
            })}
            title={
              isZh
                ? "导出全部历史打字数据与个人设置（含目标速度、双拼方案与自定义键位）为 JSON 备份。"
                : "Download all your typing data and settings (including target speeds and custom Shuangpin mappings) as a JSON backup."
            }
            onClick={() => {
              handleDownloadData();
            }}
          />
        </Field>
        <Field>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            hidden={true}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file != null) {
                void handleImportData(file);
              }
            }}
          />
          <Button
            size={16}
            icon={<Icon shape={mdiUpload} />}
            label={isZh ? "导入数据" : "Import data"}
            title={
              isZh
                ? "从导出的 JSON 备份文件导入历史练习数据并恢复用户设置（兼容旧版纯数据文件）。"
                : "Import typing history and restore user settings from a JSON backup (compatible with legacy typing-data.json files)."
            }
            onClick={() => {
              fileInputRef.current?.click();
            }}
          />
        </Field>
        <Field.Filler />
        <Field>
          <Button
            size={16}
            icon={<Icon shape={mdiDeleteForever} />}
            label={formatMessage({
              id: "t_Reset_statistics",
              defaultMessage: "Reset statistics",
            })}
            title={formatMessage({
              id: "profile.reset.description",
              defaultMessage:
                "Permanently delete all of your typing data and reset statistics.",
            })}
            onClick={() => {
              handleResetData();
            }}
          />
        </Field>
      </FieldList>

      <div className={styles.vaultCard} data-backup-vault="true">
        <div className={styles.vaultHeader}>
          <span className={styles.vaultTitle}>
            <Icon className={styles.vaultIcon} shape={mdiShieldCheckOutline} />
            {isZh ? "本地防丢保护" : "Local Anti-Loss Protection"}
          </span>
          <div className={styles.badges}>
            {persistState === "persisted" && (
              <span
                className={styles.badgeActive}
                data-vault-persisted="true"
                title={
                  isZh
                    ? "浏览器已授予持久存储权限，磁盘紧张时不会自动驱逐你的数据。"
                    : "Browser granted persistent storage — protected against automatic eviction."
                }
              >
                <Icon
                  className={styles.badgeIcon}
                  shape={mdiCheckCircleOutline}
                />
                {isZh ? "浏览器持久存储" : "Persistent storage"}
              </span>
            )}
            {desktopBackupReady && (
              <span
                className={styles.badgeActive}
                data-vault-desktop="true"
                title={
                  isZh
                    ? "每次练习与修改设置后，自动镜像备份到本机硬盘 %USERPROFILE%\\.keytrace\\web-backup.json（零云端）。"
                    : "Automatically mirrors backups to your local disk at ~/.keytrace/web-backup.json (zero cloud)."
                }
              >
                <Icon
                  className={styles.badgeIcon}
                  shape={mdiCheckCircleOutline}
                />
                {isZh
                  ? desktopTime
                    ? `桌面端自动硬盘镜像（${desktopTime}）`
                    : "桌面端自动硬盘镜像已就绪"
                  : desktopTime
                    ? `Desktop disk mirror (${desktopTime})`
                    : "Desktop disk mirror ready"}
              </span>
            )}
            {desktopNeedsUpgrade && (
              <span
                className={styles.badgeWarn}
                data-vault-desktop-upgrade="true"
                title={
                  isZh
                    ? "当前已连接旧版桌面端，升级至 v0.6.2+ 后会自动将网页端记录与设置镜像保存到本机硬盘。"
                    : "Older desktop app detected — upgrade to v0.6.2+ for automatic local disk backup mirroring."
                }
              >
                {isZh
                  ? `桌面端${desktopHealth?.version ? ` ${desktopHealth.version}` : ""}（升级至 v0.6.2+ 自动镜像）`
                  : `Desktop${desktopHealth?.version ? ` ${desktopHealth.version}` : ""} (upgrade to v0.6.2+ for mirror)`}
              </span>
            )}
          </div>
        </div>

        <p className={styles.vaultHint}>
          {desktopBackupReady
            ? isZh
              ? "已开启桌面端自动硬盘镜像，每次练习与修改设置后会自动备份至本机硬盘（~/.keytrace/web-backup.json，零云端），清理浏览器数据或换浏览器后可一键恢复。"
              : "Desktop disk mirroring is active — lessons and settings automatically back up to ~/.keytrace/web-backup.json (zero cloud) for one-click recovery."
            : desktopNeedsUpgrade
              ? isZh
                ? "已连接本地桌面端，但当前版本尚不支持自动硬盘镜像。更新桌面端至 v0.6.2+ 后，每次练习会自动备份至 ~/.keytrace/web-backup.json（零云端）。"
                : "Local desktop app is connected, but this version does not support disk mirroring yet. Update to v0.6.2+ for automatic local backups."
              : isZh
                ? "所有记录均仅存于本机。清空浏览器「Cookie 及网站数据」会清除网页记录；开启桌面端镜像或绑定下方本地文件（如 OneDrive / iCloud / 坚果云目录）可在清理或换浏览器后一键恢复。"
                : "All data stays strictly local. Clearing browser site data erases web storage; desktop disk mirroring or binding a local sync-folder file below lets you recover in one click."}
        </p>

        {showFileRow && (
          <div className={styles.fileRow} data-vault-file-row="true">
            <div className={styles.fileSummary}>
              <Icon className={styles.fileIcon} shape={mdiFolderSyncOutline} />
              {boundFile != null ? (
                <span>
                  {isZh
                    ? `已绑定自动备份文件：${boundFile.name}`
                    : `Auto-backup file: ${boundFile.name}`}
                  {fileTime != null && (
                    <span className={styles.mutedMeta}>
                      {isZh
                        ? ` · 上次写入 ${fileTime}`
                        : ` · last saved ${fileTime}`}
                    </span>
                  )}
                  {boundFile.permission !== "granted" && (
                    <span className={styles.warnMeta}>
                      {isZh
                        ? "（浏览器重启后需点击重新授权写入）"
                        : " (click to re-authorize write access)"}
                    </span>
                  )}
                </span>
              ) : (
                <span>
                  {isZh
                    ? "未绑定自动备份文件（可选：直接选定硬盘或网盘同步目录中的 JSON 文件，练完自动保存）"
                    : "No auto-backup file bound (optional: pick a JSON file in any local or cloud-sync folder for automatic saves)"}
                </span>
              )}
            </div>
            <div className={styles.fileActions}>
              {boundFile != null ? (
                <>
                  <button
                    type="button"
                    className={styles.inlinePrimaryBtn}
                    disabled={fileBusy}
                    onClick={() => {
                      void handleSyncBoundFileNow();
                    }}
                  >
                    {boundFile.permission !== "granted"
                      ? isZh
                        ? "重新授权并同步"
                        : "Re-authorize & Sync"
                      : isZh
                        ? "立即同步"
                        : "Sync now"}
                  </button>
                  <button
                    type="button"
                    className={styles.inlineMutedBtn}
                    disabled={fileBusy}
                    onClick={() => {
                      void handleUnbindFile();
                    }}
                  >
                    {isZh ? "解除绑定" : "Unbind"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.inlinePrimaryBtn}
                  data-bind-backup-file="true"
                  disabled={fileBusy}
                  onClick={() => {
                    void handleBindFile();
                  }}
                >
                  {isZh ? "绑定本地备份文件" : "Bind local backup file"}
                </button>
              )}
            </div>
          </div>
        )}

        {fileStatusNote != null && (
          <p className={styles.statusNote} role="status">
            {fileStatusNote}
          </p>
        )}
      </div>
    </div>
  );
}

function useCommands() {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { results, replaceResults, clearResults } = useResults();
  const { settings, updateSettings } = useSettings();
  return {
    handleDownloadData: () => {
      const payload = buildBackupPayload(results, settings);
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      download(blob, "keytrace-backup.json");
      recordManualExport(results.length);
    },
    handleImportData: async (file: File) => {
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        const backup = parseBackupPayload(parsed);
        if (backup == null) {
          window.alert(
            isZh
              ? "文件格式不正确，请选择有效的备份 JSON 文件。"
              : "Invalid file format. Please choose a valid JSON backup file.",
          );
          return;
        }

        const { imported, merged } = mergeBackupResults(
          results,
          backup.rawResults,
        );

        let settingsRestored = false;
        if (backup.rawSettings != null) {
          updateSettings(new Settings(backup.rawSettings));
          settingsRestored = true;
        }

        if (imported.length === 0 && !settingsRestored) {
          window.alert(
            isZh
              ? "未发现新的有效练习记录（可能已全部导入过）。"
              : "No new valid typing records found (they may already exist).",
          );
          return;
        }

        let mergedCount = results.length;
        if (imported.length > 0) {
          mergedCount = merged.length;
          replaceResults(merged);
          try {
            window.localStorage.removeItem("keybr.keytrace.lastSyncedTs");
          } catch {
            // Ignore storage restrictions.
          }
        }

        if (imported.length > 0 && settingsRestored) {
          window.alert(
            isZh
              ? `成功导入 ${imported.length} 条历史练习记录（当前共 ${mergedCount} 条），并已恢复用户设置。`
              : `Imported ${imported.length} typing records (${mergedCount} total) and restored user settings.`,
          );
        } else if (imported.length > 0) {
          window.alert(
            isZh
              ? `成功导入 ${imported.length} 条历史练习记录（当前共 ${mergedCount} 条）。`
              : `Imported ${imported.length} typing records (${mergedCount} total).`,
          );
        } else {
          window.alert(
            isZh
              ? "已恢复用户设置（历史练习记录无新增）。"
              : "Restored user settings (no new typing records to import).",
          );
        }
      } catch {
        window.alert(
          isZh
            ? "读取或解析 JSON 文件失败，请确认文件未损坏。"
            : "Failed to read or parse the JSON file.",
        );
      }
    },
    handleResetData: () => {
      const message = formatMessage({
        id: "profile.reset.message",
        defaultMessage:
          "Are you sure you want to delete all data and reset your profile? " +
          "This operation is permanent and cannot be undone!",
      });
      if (window.confirm(message)) {
        clearResults();
      }
    },
  };
}

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.setAttribute("href", URL.createObjectURL(blob));
  a.setAttribute("download", name);
  a.setAttribute("hidden", "");
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
