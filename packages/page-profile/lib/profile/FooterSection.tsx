import { useResults } from "@keybr/result";
import {
  bindAutoBackupFolder,
  type BoundBackupFolderInfo,
  buildBackupPayload,
  clearBackupVaultAlert,
  DESKTOP_DOWNLOAD_DIRECT_URL,
  DESKTOP_RELEASES_FALLBACK_URL,
  detectBackupEnvironment,
  dismissBackupReminder,
  getBackupReminderInfo,
  getBackupVaultAlert,
  getBoundBackupFolderInfo,
  getLastMirrorTimestamps,
  getStoragePersistenceState,
  hasUserCustomSettings,
  isAutoBackupFolderSupported,
  type KeyTraceBackupFile,
  type KeyTraceBridgeHealth,
  mergeBackupResults,
  parseBackupPayload,
  probeKeyTraceBridge,
  recordManualExport,
  type StoragePersistenceState,
  subscribeBackupVault,
  unbindAutoBackupFolder,
  writeBoundBackupFolder,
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
  const { results, replaceResults } = useResults();
  const { settings, updateSettings } = useSettings();
  const { handleDownloadData, handleImportData, handleResetData } =
    useCommands();

  const [, setVaultTick] = useState(0);
  const [persistState, setPersistState] =
    useState<StoragePersistenceState>("unsupported");
  const [desktopHealth, setDesktopHealth] =
    useState<KeyTraceBridgeHealth | null>(null);
  const [bridgeChecked, setBridgeChecked] = useState(false);
  const [boundFolder, setBoundFolder] = useState<BoundBackupFolderInfo | null>(
    null,
  );
  const [folderBusy, setFolderBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<{
    readonly text: string;
    readonly tone: "success" | "error" | "neutral";
  } | null>(null);

  const env = detectBackupEnvironment();
  const folderApiSupported = isAutoBackupFolderSupported();
  const vaultAlert = getBackupVaultAlert();

  const refreshVaultInfo = useCallback(() => {
    void getStoragePersistenceState().then(setPersistState);
    if (folderApiSupported) {
      void getBoundBackupFolderInfo().then(setBoundFolder);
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
  }, [folderApiSupported]);

  useEffect(() => {
    refreshVaultInfo();
    const unsub = subscribeBackupVault(() => {
      setVaultTick((t) => t + 1);
      if (folderApiSupported) {
        void getBoundBackupFolderInfo().then(setBoundFolder);
      }
    });
    return unsub;
  }, [refreshVaultInfo, folderApiSupported]);

  const reminder = getBackupReminderInfo(results.length);
  const mirrors = getLastMirrorTimestamps();
  const desktopConnected = desktopHealth != null;
  const desktopBackupReady = desktopHealth?.webBackupSupported === true;
  const desktopNeedsUpgrade = desktopConnected && !desktopBackupReady;
  const hasAutoMirror =
    desktopBackupReady ||
    (boundFolder != null && boundFolder.permission === "granted");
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
  const showFolderRow =
    folderApiSupported &&
    (boundFolder != null || (bridgeChecked && !desktopConnected));

  const handleBindFolder = async () => {
    setFolderBusy(true);
    setStatusNote(null);
    try {
      const res = await bindAutoBackupFolder({ locale, results, settings });
      if (res.ok) {
        if (res.existingBackup != null) {
          const { merged } = mergeBackupResults(
            results,
            res.existingBackup.rawResults,
          );
          replaceResults(merged);
          if (
            !hasUserCustomSettings(settings) &&
            res.existingBackup.rawSettings != null
          ) {
            updateSettings(new Settings(res.existingBackup.rawSettings));
          }
        }
        setBoundFolder({ name: res.name, permission: "granted" });
        setStatusNote({
          tone: "success",
          text:
            res.existingBackup != null
              ? isZh
                ? `已绑定目录「${res.name}」并合并历史记录，当前共 ${res.mergedResultCount} 轮。`
                : `Bound folder "${res.name}" and merged history (${res.mergedResultCount} lessons total).`
              : isZh
                ? `已绑定目录「${res.name}」，之后每次练习结束自动同步。`
                : `Bound folder "${res.name}". Backups sync automatically after each lesson.`,
        });
      } else if (!res.cancelled) {
        const messages = {
          unsupported: isZh
            ? "当前浏览器不支持选择备份目录，可手动导出 JSON 备份。"
            : "This browser does not support backup folders. Export a JSON backup manually.",
          system_dir_blocked: isZh
            ? "浏览器不允许直接访问系统目录。请按步骤操作：在「文档」或网盘目录中新建 KeyTrace 文件夹 → 选择文件夹 → 确定。"
            : "The browser blocks access to this system directory. Follow these steps: create a KeyTrace folder in Documents or a cloud-sync directory → Select Folder → Confirm.",
          incognito_blocked: isZh
            ? "当前浏览环境限制了目录访问（如无痕模式）。请在普通窗口重试，或手动导出 JSON 备份。"
            : "This browsing environment restricts folder access (for example, private browsing). Retry in a regular window or export a JSON backup manually.",
          permission_denied: isZh
            ? "浏览器未授予目录写入权限，当前记录仅保存于浏览器本地。可重新选择目录并允许写入。"
            : "The browser did not grant folder write access. Records remain in browser storage. Select a folder again and allow writing.",
          write_failed: isZh
            ? "备份目录写入失败。请检查目录是否可用、磁盘空间和写入权限后重试。"
            : "Writing to the backup folder failed. Check folder availability, disk space and write permissions, then retry.",
          picker_failed: isZh
            ? "无法打开目录选择器。可重试或手动导出 JSON 备份。"
            : "The folder picker could not open. Retry or export a JSON backup manually.",
        };
        setStatusNote({ tone: "error", text: messages[res.error] });
      }
    } finally {
      setFolderBusy(false);
    }
  };

  const handleSyncBoundFolderNow = async (restoreAll = false) => {
    setFolderBusy(true);
    setStatusNote(null);
    try {
      const recovery =
        restoreAll && vaultAlert?.type === "drop_guard"
          ? vaultAlert.payload
          : null;
      const merged =
        recovery != null
          ? mergeBackupResults(results, recovery.rawResults).merged
          : results;
      const restoredSettings =
        recovery?.rawSettings != null && !hasUserCustomSettings(settings)
          ? new Settings(recovery.rawSettings)
          : settings;
      if (recovery != null) {
        replaceResults(merged);
        if (restoredSettings !== settings) updateSettings(restoredSettings);
      }
      const payloadJson = JSON.stringify(
        buildBackupPayload(merged, restoredSettings),
        null,
        2,
      );
      const res = await writeBoundBackupFolder(payloadJson, {
        locale,
        requestPermission: true,
        forceOverwrite: recovery != null,
      });
      if (res.ok) {
        clearBackupVaultAlert();
        setStatusNote({
          tone: "success",
          text:
            recovery != null
              ? isZh
                ? `已合并恢复全部记录并同步备份，当前共 ${merged.length} 轮。`
                : `Merged all records and synced the backup (${merged.length} lessons total).`
              : isZh
                ? "已写入最新备份。"
                : "Latest backup written.",
        });
      } else {
        const messages = {
          unsupported: isZh
            ? "当前浏览器不支持目录备份，可手动导出 JSON。"
            : "This browser does not support folder backups. Export JSON manually.",
          no_folder: isZh
            ? "尚未绑定备份目录，请选择备份文件夹。"
            : "No backup folder is bound. Select a backup folder.",
          permission_prompt: isZh
            ? "尚未获得写入权限，可重新授权并同步。"
            : "Write access is pending. Re-authorize and sync to continue.",
          permission_denied: isZh
            ? "浏览器已拒绝写入权限，当前仅保存于浏览器本地；可重新选择目录。"
            : "The browser denied write access. Records remain in browser storage. Select a folder again.",
          folder_missing: isZh
            ? "备份目录当前不可用，请重新选择目录。"
            : "The backup folder is unavailable. Select a folder again.",
          drop_guard: isZh
            ? "目录中的记录多于浏览器本地，已暂停写入。可合并恢复全部记录后同步。"
            : "The folder contains more records than browser storage. Writing is paused. Merge all records to restore and sync.",
          write_failed: isZh
            ? "备份写入失败，请检查目录、磁盘空间和写入权限后重试。"
            : "Backup writing failed. Check the folder, disk space and write permissions, then retry.",
        };
        setStatusNote({ tone: "error", text: messages[res.reason] });
      }
    } finally {
      setBoundFolder(await getBoundBackupFolderInfo());
      setFolderBusy(false);
    }
  };

  const handleUnbindFolder = async () => {
    setFolderBusy(true);
    setStatusNote(null);
    try {
      await unbindAutoBackupFolder();
      setBoundFolder(null);
      setStatusNote({
        tone: "neutral",
        text: isZh
          ? "已解除自动备份目录绑定，目录中的备份文件保留。"
          : "Backup folder unbound. Existing backup files remain in the folder.",
      });
    } finally {
      setFolderBusy(false);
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
              href={DESKTOP_DOWNLOAD_DIRECT_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              {isZh ? "下载新版桌面端" : "Get latest desktop"}
            </a>
            <a
              className={styles.inlineMutedLink}
              href={DESKTOP_RELEASES_FALLBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              {isZh
                ? "备用下载（GitHub Releases）"
                : "Alternative download (GitHub Releases)"}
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
                    ? "每次练习与修改设置后，自动镜像备份到本机硬盘 ~/.keytrace/web-backup.json（仅本地保存）。"
                    : "Automatically mirrors backups to your local disk at ~/.keytrace/web-backup.json (local-only)."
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
              ? "桌面端硬盘镜像已启用。练习记录与设置自动备份至 ~/.keytrace/web-backup.json，仅在本机保存。"
              : "Desktop disk mirroring is active. Lessons and settings are backed up to ~/.keytrace/web-backup.json on this device only."
            : boundFolder != null
              ? boundFolder.permission === "granted"
                ? isZh
                  ? "已开启本地目录自动备份，练习记录与设置会自动同步至所选文件夹。"
                  : "Local folder auto-backup is active. Lessons and settings sync automatically to the selected folder."
                : boundFolder.permission === "prompt"
                  ? isZh
                    ? "已绑定本地备份目录，重新授权后即可恢复自动写入。"
                    : "A local backup folder is bound. Re-authorize write access to resume automatic sync."
                  : isZh
                    ? "本地备份目录写入权限已关闭，当前记录仅保存在浏览器本地。"
                    : "Write access to the backup folder is disabled. Records are currently stored in this browser only."
              : desktopNeedsUpgrade
                ? isZh
                  ? "已连接桌面端，但当前版本尚不支持硬盘镜像。升级至 v0.6.2+ 后可启用本机硬盘镜像备份。"
                  : "The connected desktop version does not support disk mirroring yet. Upgrading to v0.6.2+ enables local disk mirroring."
                : env.os === "windows"
                  ? isZh
                    ? "练习记录与设置保存在浏览器本地，清除网站数据会删除这些记录。可使用 Windows 桌面端硬盘镜像，或绑定本地备份目录（如「文档」或 OneDrive）；也可手动导出 JSON 备份。"
                    : "Lessons and settings are stored locally in this browser. Clearing site data deletes these records. Use Windows desktop disk mirroring, bind a local backup folder (such as Documents or OneDrive), or export a JSON backup manually."
                  : env.directoryPickerSupported
                    ? isZh
                      ? "练习记录与设置保存在浏览器本地，清除网站数据会删除这些记录。可绑定本地、iCloud 或 OneDrive 文件夹自动备份，也可手动导出 JSON 备份。"
                      : "Lessons and settings are stored locally in this browser. Clearing site data deletes these records. Bind a local, iCloud or OneDrive folder for automatic backups, or export a JSON backup manually."
                    : isZh
                      ? "练习记录与设置保存在浏览器本地，清除网站数据会删除这些记录。当前浏览器不支持绑定备份目录，可手动导出 JSON 备份至本地、iCloud 或 OneDrive 文件夹。"
                      : "Lessons and settings are stored locally in this browser. Clearing site data deletes these records. This browser does not support folder binding. Export a JSON backup manually to a local, iCloud or OneDrive folder."}
        </p>

        {vaultAlert != null && (
          <div
            className={styles.vaultAlert}
            data-vault-alert={vaultAlert.type}
            role="status"
          >
            <span>
              {vaultAlert.type === "drop_guard"
                ? isZh
                  ? `目录「${vaultAlert.folderName}」中有 ${vaultAlert.diskResultCount} 轮记录，多于本地的 ${vaultAlert.localResultCount} 轮，已暂停写入以保留历史记录。`
                  : `Folder "${vaultAlert.folderName}" contains ${vaultAlert.diskResultCount} lessons, more than the ${vaultAlert.localResultCount} stored locally. Writing is paused to preserve history.`
                : vaultAlert.type === "folder_missing"
                  ? isZh
                    ? `备份目录「${vaultAlert.folderName}」当前不可用，自动同步已暂停。请重新选择目录。`
                    : `Backup folder "${vaultAlert.folderName}" is unavailable. Automatic sync is paused. Select a folder again.`
                  : isZh
                    ? `浏览器已拒绝写入目录「${vaultAlert.folderName}」，当前仅保存于浏览器本地。可重新选择目录。`
                    : `The browser denied write access to "${vaultAlert.folderName}". Records remain in browser storage. Select a folder again.`}
            </span>
            <button
              type="button"
              className={styles.inlinePrimaryBtn}
              disabled={folderBusy}
              onClick={() => {
                if (vaultAlert.type === "drop_guard") {
                  void handleSyncBoundFolderNow(true);
                } else {
                  void handleBindFolder();
                }
              }}
            >
              {vaultAlert.type === "drop_guard"
                ? isZh
                  ? "合并恢复全部记录"
                  : "Merge and restore all records"
                : isZh
                  ? "重新选择目录"
                  : "Select folder again"}
            </button>
          </div>
        )}

        {showFolderRow && (
          <div
            className={styles.folderRow}
            data-vault-file-row="true"
            data-vault-folder-row="true"
          >
            <div className={styles.folderSummary}>
              <Icon
                className={styles.folderIcon}
                shape={mdiFolderSyncOutline}
              />
              {boundFolder != null ? (
                <span>
                  {isZh
                    ? `已绑定自动备份目录：${boundFolder.name}`
                    : `Auto-backup folder: ${boundFolder.name}`}
                  {fileTime != null && (
                    <span className={styles.mutedMeta}>
                      {isZh
                        ? ` · 上次写入 ${fileTime}`
                        : ` · last saved ${fileTime}`}
                    </span>
                  )}
                  {boundFolder.permission !== "granted" && (
                    <span className={styles.warnMeta}>
                      {boundFolder.permission === "prompt"
                        ? isZh
                          ? "（需重新授权写入；如弹窗提供「每次访问时都允许」，选择该项可保持后续自动写入）"
                          : ' (write access needs re-authorization; choose "Allow on every visit" if offered to keep future visits synced automatically)'
                        : isZh
                          ? "（浏览器已拒绝写入权限，当前仅保存于浏览器本地；可重新选择目录）"
                          : " (the browser denied write access; records remain in browser storage; select a folder again)"}
                    </span>
                  )}
                </span>
              ) : (
                <span>
                  {isZh
                    ? "未绑定自动备份目录（操作步骤：在「文档」或网盘目录中新建 KeyTrace 文件夹 → 选择文件夹 → 确定）"
                    : "No auto-backup folder bound (steps: create a KeyTrace folder in Documents or a synced drive → Select Folder → Confirm)"}
                </span>
              )}
            </div>
            <div className={styles.folderActions}>
              {boundFolder != null ? (
                <>
                  <button
                    type="button"
                    className={styles.inlinePrimaryBtn}
                    disabled={folderBusy}
                    onClick={() => {
                      if (boundFolder.permission === "denied") {
                        void handleBindFolder();
                      } else {
                        void handleSyncBoundFolderNow();
                      }
                    }}
                  >
                    {boundFolder.permission === "denied"
                      ? isZh
                        ? "重新选择目录"
                        : "Select folder again"
                      : boundFolder.permission === "prompt"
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
                    disabled={folderBusy}
                    onClick={() => {
                      void handleUnbindFolder();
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
                  disabled={folderBusy}
                  onClick={() => {
                    void handleBindFolder();
                  }}
                >
                  {isZh ? "选择备份文件夹" : "Select backup folder"}
                </button>
              )}
            </div>
          </div>
        )}

        {statusNote != null && (
          <p
            className={
              statusNote.tone === "error"
                ? styles.statusNoteError
                : statusNote.tone === "neutral"
                  ? styles.statusNoteNeutral
                  : styles.statusNote
            }
            data-status-tone={statusNote.tone}
            role={statusNote.tone === "error" ? "alert" : "status"}
          >
            {statusNote.text}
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
          "This operation is permanent and cannot be undone.",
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
