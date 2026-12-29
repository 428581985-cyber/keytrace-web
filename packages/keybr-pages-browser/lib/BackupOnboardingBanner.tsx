import { useResults } from "@keybr/result";
import {
  acknowledgeBrowserOnlyBackup,
  type BackupVaultAlert,
  bindAutoBackupFolder,
  type BoundBackupFolderInfo,
  buildBackupPayload,
  clearBackupVaultAlert,
  DESKTOP_DOWNLOAD_DIRECT_URL,
  DESKTOP_RELEASES_FALLBACK_URL,
  detectBackupEnvironment,
  getBackupVaultAlert,
  getBoundBackupFolderInfo,
  hasUserCustomSettings,
  type KeyTraceBridgeHealth,
  markDesktopDownloadStarted,
  mergeBackupResults,
  type ParsedBackupPayload,
  probeKeyTraceBridge,
  recordDesktopMirrorSuccess,
  resetDesktopDownloadPending,
  saveDesktopWebBackup,
  shouldShowBackupOnboarding,
  subscribeBackupVault,
  writeBoundBackupFolder,
} from "@keybr/result-loader";
import { Settings, useSettings } from "@keybr/settings";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";
import * as styles from "./BackupOnboardingBanner.module.less";
import { getBottomRightToastContainer } from "./toast-stack.ts";

type View = "idle" | "browser_only" | "waiting" | "closed";
const SESSION_KEY = "keybr.backup.onboardingSession.v1";

function sessionDismissed(key: string): boolean {
  try {
    return window.sessionStorage.getItem(`${SESSION_KEY}:${key}`) === "1";
  } catch {
    return false;
  }
}

function dismissForSession(key: string): void {
  try {
    window.sessionStorage.setItem(`${SESSION_KEY}:${key}`, "1");
  } catch {
    // The component's state still handles dismissal if storage is unavailable.
  }
}

function getDemo(): string | null {
  if (
    typeof window === "undefined" ||
    !["localhost", "127.0.0.1"].includes(window.location.hostname)
  ) {
    return null;
  }
  const demo = new URLSearchParams(window.location.search).get(
    "demoBackupPrompt",
  );
  return ["onboarding", "reauth", "denied", "drop_guard"].includes(demo ?? "")
    ? demo
    : null;
}

export function BackupOnboardingBanner(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { results, replaceResults } = useResults();
  const { settings, updateSettings } = useSettings();
  const [environment] = useState(detectBackupEnvironment);
  const [demo, setDemo] = useState(getDemo);
  const [boundFolder, setBoundFolder] = useState<BoundBackupFolderInfo | null>(
    null,
  );
  const [folderChecked, setFolderChecked] = useState(false);
  const [health, setHealth] = useState<KeyTraceBridgeHealth | null>(null);
  const [bridgeChecked, setBridgeChecked] = useState(false);
  const [alert, setAlert] = useState<BackupVaultAlert>(getBackupVaultAlert);
  const [view, setView] = useState<View>("idle");
  const [reauthDismissed, setReauthDismissed] = useState(false);
  const [deniedDismissed, setDeniedDismissed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<{
    text: string;
    duration: number;
  } | null>(null);
  const hasResults = results.length > 0;
  const latest = useRef({ results, settings });
  useEffect(() => {
    latest.current = { results, settings };
  }, [results, settings]);

  useEffect(() => {
    let cancelled = false;
    let revision = 0;
    const refresh = () => {
      setAlert(getBackupVaultAlert());
      const current = ++revision;
      void getBoundBackupFolderInfo().then((folder) => {
        if (!cancelled && current === revision) {
          setBoundFolder(folder);
          setFolderChecked(true);
        }
      });
    };
    const unsubscribe = subscribeBackupVault(refresh);
    refresh();
    void probeKeyTraceBridge().then((next) => {
      if (!cancelled) {
        setHealth(next);
        setBridgeChecked(true);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (success == null) return;
    const timer = window.setTimeout(() => {
      setSuccess(null);
      setView("closed");
    }, success.duration);
    return () => window.clearTimeout(timer);
  }, [success]);

  useEffect(() => {
    if (view !== "waiting" || !hasResults) return;
    let cancelled = false;
    let inFlight = false;
    let attempts = 0;
    const timer = window.setInterval(() => {
      if (++attempts >= 60) window.clearInterval(timer);
      if (inFlight) return;
      inFlight = true;
      void (async () => {
        try {
          const next = await probeKeyTraceBridge();
          if (cancelled || next?.webBackupSupported !== true) return;
          const current = latest.current;
          const saved = await saveDesktopWebBackup(
            JSON.stringify(
              buildBackupPayload(current.results, current.settings),
            ),
          );
          if (cancelled || !saved) return;
          window.clearInterval(timer);
          setHealth(next);
          recordDesktopMirrorSuccess();
          resetDesktopDownloadPending();
          setView("closed");
          setSuccess({
            text: isZh
              ? "已连接 KeyTrace 桌面端，完成首次本机硬盘备份。"
              : "Connected to KeyTrace Desktop. The first local disk backup is complete.",
            duration: 4000,
          });
        } catch {
          // Keep polling quietly until desktop bridge is ready.
        } finally {
          inFlight = false;
        }
      })();
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [view, hasResults, isZh]);

  const windows = environment.os === "windows";
  const count = demo ? Math.max(5, results.length) : results.length;
  const folder =
    demo === "reauth"
      ? { name: "KeyTrace备份", permission: "prompt" as const }
      : boundFolder;
  const activeAlert: BackupVaultAlert =
    demo === "denied"
      ? { type: "permission_denied", folderName: "KeyTrace备份" }
      : demo === "drop_guard"
        ? {
            type: "drop_guard",
            folderName: "KeyTrace备份",
            diskResultCount: 12,
            localResultCount: count,
            payload: { rawResults: [], rawSettings: null, exportedAt: null },
          }
        : demo != null
          ? null
          : alert;

  const clearAlert = () => {
    setDemo(null);
    clearBackupVaultAlert();
    setAlert(null);
    setNotice(null);
  };
  const close = () => {
    setDemo(null);
    setView("closed");
    setSuccess(null);
  };
  const skip = () => {
    clearAlert();
    setReauthDismissed(true);
    setView("browser_only");
  };
  const acknowledge = () => {
    if (results.length > 0) {
      acknowledgeBrowserOnlyBackup(results.length);
    }
    close();
  };
  const hydrate = (payload: ParsedBackupPayload) => {
    const { merged } = mergeBackupResults(results, payload.rawResults);
    replaceResults(merged);
    const restoredSettings =
      !hasUserCustomSettings(settings) && payload.rawSettings != null
        ? new Settings(payload.rawSettings)
        : settings;
    if (restoredSettings !== settings) updateSettings(restoredSettings);
    return { merged, restoredSettings };
  };
  const failed = () =>
    setNotice(
      isZh
        ? "未完成备份写入，记录仍保存在当前浏览器本地。可重试或在「个人资料」页导出 JSON。"
        : "The backup write did not complete. Records remain in this browser. Retry or export JSON on the Profile page.",
    );

  const bindFolder = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await bindAutoBackupFolder({ locale, results, settings });
      if (result.ok) {
        if (result.existingBackup != null) hydrate(result.existingBackup);
        clearAlert();
        setBoundFolder({ name: result.name, permission: "granted" });
        setReauthDismissed(true);
        setView("closed");
        setSuccess({
          text: isZh
            ? result.existingBackup != null
              ? `已绑定目录「${result.name}」并合并历史记录，当前共 ${result.mergedResultCount} 轮。`
              : `已绑定目录「${result.name}」并写入首次备份。`
            : result.existingBackup != null
              ? `Bound folder "${result.name}" and merged history. There are now ${result.mergedResultCount} lessons.`
              : `Bound folder "${result.name}" and saved the first backup.`,
          duration: 4000,
        });
      } else if (!result.cancelled) {
        if (result.error === "system_dir_blocked") {
          setNotice(
            isZh
              ? "浏览器不允许直接访问系统根目录。请按步骤操作：在「文档」或网盘目录中新建 KeyTrace 文件夹 → 选择文件夹 → 确定。"
              : "The browser blocks system root folders. Follow these steps: create a KeyTrace folder in Documents or a synced drive → Select Folder → Confirm.",
          );
        } else if (result.error === "incognito_blocked") {
          setNotice(
            isZh
              ? "隐私或无痕模式不允许访问备份目录。请使用普通窗口，或在「个人资料」页手动导出 JSON。"
              : "Private or incognito mode blocks directory access. Use a normal window or export JSON manually on the Profile page.",
          );
        } else failed();
      }
    } catch {
      failed();
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    if (folder == null) return;
    if (demo != null) {
      setDemo(null);
      setReauthDismissed(true);
      setSuccess({
        text: isZh
          ? `已恢复自动写入「${folder.name}」`
          : `Auto-sync to "${folder.name}" has resumed.`,
        duration: 3000,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const result = await writeBoundBackupFolder(
        JSON.stringify(buildBackupPayload(results, settings)),
        { locale, requestPermission: true },
      );
      if (result.ok) {
        setDemo(null);
        setReauthDismissed(true);
        setBoundFolder({ ...folder, permission: "granted" });
        setSuccess({
          text: isZh
            ? `已恢复自动写入「${folder.name}」`
            : `Auto-sync to "${folder.name}" has resumed.`,
          duration: 3000,
        });
      } else if (result.reason === "permission_denied") {
        setDemo(null);
        setAlert({ type: "permission_denied", folderName: folder.name });
      } else if (getBackupVaultAlert() == null) failed();
    } catch {
      failed();
    } finally {
      setBusy(false);
    }
  };

  const mergeRestore = async () => {
    if (activeAlert?.type !== "drop_guard") return;
    if (demo != null) {
      close();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const { merged, restoredSettings } = hydrate(activeAlert.payload);
      const result = await writeBoundBackupFolder(
        JSON.stringify(buildBackupPayload(merged, restoredSettings)),
        { locale, requestPermission: true, forceOverwrite: true },
      );
      if (result.ok) {
        clearAlert();
        close();
      } else {
        setAlert(getBackupVaultAlert());
        failed();
      }
    } catch {
      failed();
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    clearAlert();
    setReauthDismissed(true);
    setView("waiting");
    markDesktopDownloadStarted();
    const link = document.createElement("a");
    link.href = DESKTOP_DOWNLOAD_DIRECT_URL;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = "";
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };
  const button = (label: string, onClick: () => void, primary = false) => (
    <button
      type="button"
      className={primary ? styles.primaryBtn : styles.dismissBtn}
      disabled={busy}
      onClick={onClick}
    >
      {label}
    </button>
  );
  const folderButton = button(
    isZh ? "重新选择备份目录" : "Select backup folder",
    () => void bindFolder(),
    true,
  );
  const desktopButton = button(
    isZh ? "下载 Windows 桌面端" : "Download Windows desktop",
    download,
    true,
  );
  const skipButton = button(isZh ? "暂不设置" : "Skip", skip);
  let body: ReactNode;
  let actions: ReactNode;
  let state: string;

  if (
    typeof document === "undefined" ||
    (results.length === 0 &&
      demo == null &&
      view !== "browser_only" &&
      view !== "waiting" &&
      success == null)
  )
    return null;
  if (
    activeAlert != null &&
    !(
      activeAlert.type === "permission_denied" &&
      (deniedDismissed ||
        (demo == null && sessionDismissed(`denied:${activeAlert.folderName}`)))
    )
  ) {
    state = activeAlert.type;
    if (activeAlert.type === "drop_guard") {
      body = isZh
        ? `备份目录「${activeAlert.folderName}」中有 ${activeAlert.diskResultCount} 轮记录，当前浏览器有 ${activeAlert.localResultCount} 轮。自动写入已暂停，可合并恢复全部记录后继续备份。`
        : `Backup folder "${activeAlert.folderName}" contains ${activeAlert.diskResultCount} lessons; this browser contains ${activeAlert.localResultCount}. Auto-sync is paused. Merge and restore all records to continue backups.`;
      actions = (
        <>
          {button(
            isZh ? "合并恢复全部记录" : "Merge & restore all",
            () => void mergeRestore(),
            true,
          )}
          {button(isZh ? "关闭" : "Dismiss", () => {
            clearAlert();
            close();
          })}
        </>
      );
    } else if (activeAlert.type === "folder_missing") {
      body = isZh
        ? `原备份目录「${activeAlert.folderName}」已移动或删除。练习记录仍保存在当前浏览器本地，可重新选择备份目录。`
        : `The previous backup folder "${activeAlert.folderName}" was moved or deleted. Records remain safely stored in this browser. Select a backup folder to resume backups.`;
      actions = (
        <>
          {folderButton}
          {skipButton}
        </>
      );
    } else {
      body = isZh
        ? windows
          ? `已暂停向「${activeAlert.folderName}」自动写入。后续记录将仅保存在当前浏览器本地，请避免清除 app.keytrace.me 的 Cookie 及网站数据。安装 Windows 桌面端后，练习记录与设置可自动镜像至本机硬盘且无需浏览器授权，同时可统计日常打字中的易错键并反哺针对性训练。`
          : `已暂停向「${activeAlert.folderName}」自动写入。后续记录将仅保存在当前浏览器本地，请避免清除 app.keytrace.me 的 Cookie 及网站数据。`
        : windows
          ? `Automatic writes to "${activeAlert.folderName}" are paused. New records will be stored only in this browser; avoid clearing cookies and site data for app.keytrace.me. KeyTrace Desktop mirrors records and settings to local disk without browser permission prompts and uses everyday typing errors to guide targeted practice.`
          : `Automatic writes to "${activeAlert.folderName}" are paused. New records will be stored only in this browser. Avoid clearing cookies and site data for app.keytrace.me.`;
      actions = (
        <>
          {windows ? desktopButton : folderButton}
          {button(isZh ? "知道了" : "Got it", () => {
            if (demo == null) {
              dismissForSession(`denied:${activeAlert.folderName}`);
              dismissForSession("onboarding");
              if (folder != null) dismissForSession(`reauth:${folder.name}`);
            }
            setDeniedDismissed(true);
            setReauthDismissed(true);
            clearAlert();
            close();
          })}
        </>
      );
    }
  } else if (
    folder?.permission === "prompt" &&
    !reauthDismissed &&
    (demo === "reauth" || !sessionDismissed(`reauth:${folder.name}`))
  ) {
    state = "reauth";
    body = isZh
      ? `备份目录「${folder.name}」需重新授权以恢复自动写入。点击「恢复同步」后，如弹窗提供「每次访问时都允许」，选择该项即可在后续访问中保持自动写入。`
      : `Backup folder "${folder.name}" needs write permission to resume auto-sync. After clicking "Resume sync", choose "Allow on every visit" if offered so future visits stay synced automatically.`;
    actions = (
      <>
        {button(isZh ? "恢复同步" : "Resume sync", () => void resume(), true)}
        {button(isZh ? "本次暂不" : "Not now", () => {
          if (demo == null) {
            dismissForSession(`reauth:${folder.name}`);
            dismissForSession("onboarding");
          }
          setReauthDismissed(true);
          close();
        })}
      </>
    );
  } else if (success != null) {
    state = "success";
    body = success.text;
    actions = button(isZh ? "关闭" : "Dismiss", close);
  } else if (view === "waiting") {
    state = "waiting";
    body = (
      <>
        {isZh
          ? "正在下载 Windows 安装包（如连接较慢可使用 "
          : "Downloading the Windows installer (if the connection is slow, use the "}
        <a
          href={DESKTOP_RELEASES_FALLBACK_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub Releases
        </a>
        {isZh
          ? " 备用链接）。安装并启动后，页面将自动连接并完成首次硬盘备份。"
          : " fallback link). After installation and launch, this page will connect automatically and complete the first disk backup."}
      </>
    );
    actions = button(isZh ? "关闭" : "Dismiss", close);
  } else if (view === "browser_only") {
    state = "browser_only";
    body = isZh
      ? "已保持仅浏览器本地存储。请避免清除 app.keytrace.me 的 Cookie 及网站数据；后续可随时在「个人资料」页配置自动备份或导出 JSON。"
      : "Data remains stored in this browser only. Avoid clearing cookies and site data for app.keytrace.me. You can configure automatic backup or export JSON anytime on the Profile page.";
    actions = button(isZh ? "知道了" : "Got it", acknowledge);
  } else if (
    view === "idle" &&
    (demo === "onboarding" ||
      (bridgeChecked &&
        folderChecked &&
        !sessionDismissed("onboarding") &&
        shouldShowBackupOnboarding({
          resultCount: results.length,
          desktopBackupReady: health?.webBackupSupported === true,
          desktopNeedsUpgrade:
            health != null && health.webBackupSupported !== true,
          boundFolder,
        })))
  ) {
    state = "onboarding";
    if (!windows && !environment.directoryPickerSupported) {
      body = isZh
        ? `当前已有 ${count} 轮练习记录，仅存于当前浏览器本地。请避免清除 app.keytrace.me 的 Cookie 及网站数据；可随时在「个人资料」页手动导出 JSON 备份。`
        : `There are ${count} practice records stored only in this browser. Avoid clearing cookies and site data for app.keytrace.me. You can export a JSON backup anytime on the Profile page.`;
      actions = button(isZh ? "知道了" : "Got it", acknowledge);
    } else {
      body = isZh
        ? `当前已有 ${count} 轮练习记录，可配置本地自动备份。`
        : `There are ${count} practice records. You can configure automatic local backups.`;
      actions = (
        <>
          {environment.directoryPickerSupported &&
            button(
              isZh ? "选择本地备份文件夹" : "Select local backup folder",
              () => void bindFolder(),
              true,
            )}
          {windows && desktopButton}
          {skipButton}
        </>
      );
    }
  } else return null;

  const sections =
    state === "onboarding" && (environment.directoryPickerSupported || windows)
      ? [
          ...(environment.directoryPickerSupported
            ? [
                {
                  key: "folder",
                  label: isZh ? "选择本地文件夹：" : "Select a local folder: ",
                  text: isZh
                    ? windows
                      ? "点击后在「文档」或网盘目录中新建 KeyTrace 文件夹 → 选择文件夹 → 确定。应用仅读写所选目录，不上传云端。"
                      : "点击后在「文档」、iCloud 或 OneDrive 目录中新建 KeyTrace 文件夹 → 选择文件夹 → 确定。应用仅读写所选目录，不上传云端。"
                    : `Create a KeyTrace folder in Documents or ${windows ? "a synced drive" : "iCloud or OneDrive"} → Select Folder → Confirm. The app only reads and writes the selected folder and does not upload to the cloud.`,
                },
              ]
            : []),
          ...(windows
            ? [
                {
                  key: "desktop",
                  label: isZh
                    ? "安装 KeyTrace 桌面端："
                    : "Install KeyTrace Desktop: ",
                  text: isZh
                    ? "安装后自动镜像练习记录与设置至本机硬盘（免浏览器授权），同时可统计日常打字中的易错键，反哺针对性训练。"
                    : "Automatically mirrors practice records and settings to local disk without browser permission prompts, and analyzes everyday typing errors to guide targeted practice.",
                },
              ]
            : []),
        ]
      : [];
  return createPortal(
    <aside
      className={styles.banner}
      data-backup-onboarding-banner="true"
      data-backup-state={state}
      role="status"
      aria-live="polite"
      aria-busy={busy}
    >
      <span className={styles.title}>{isZh ? "本地备份" : "Local backup"}</span>
      <div className={styles.body}>{body}</div>
      {sections.length > 0 && (
        <div className={styles.sections}>
          {sections.map((section) => (
            <div key={section.key} className={styles.body}>
              <span className={styles.sectionLabel}>{section.label}</span>
              {section.text}
            </div>
          ))}
        </div>
      )}
      {notice && <div className={styles.body}>{notice}</div>}
      <div className={styles.actions}>{actions}</div>
    </aside>,
    getBottomRightToastContainer(),
  );
}
