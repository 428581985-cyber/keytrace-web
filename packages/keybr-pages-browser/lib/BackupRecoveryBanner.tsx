import { useResults } from "@keybr/result";
import {
  dismissRecoveryBanner,
  isRecoveryDismissedFor,
  loadDesktopWebBackup,
  mergeBackupResults,
  parseBackupPayload,
  type ParsedBackupPayload,
} from "@keybr/result-loader";
import { Settings, useSettings } from "@keybr/settings";
import { Icon } from "@keybr/widget";
import { mdiBackupRestore } from "@mdi/js";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";
import * as styles from "./BackupRecoveryBanner.module.less";
import { getBottomRightToastContainer } from "./toast-stack.ts";

function formatShortDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function BackupRecoveryBanner(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { results, replaceResults } = useResults();
  const { updateSettings } = useSettings();
  const [candidate, setCandidate] = useState<ParsedBackupPayload | null>(null);
  const [restoredMsg, setRestoredMsg] = useState<string | null>(null);

  useEffect(() => {
    if (results.length > 0) {
      return;
    }
    let cancelled = false;
    void loadDesktopWebBackup()
      .then((raw) => {
        if (cancelled || raw == null) {
          return;
        }
        const parsed = parseBackupPayload(raw);
        if (parsed == null) {
          return;
        }
        if (parsed.rawResults.length === 0 && parsed.rawSettings == null) {
          return;
        }
        if (isRecoveryDismissedFor(parsed.exportedAt)) {
          return;
        }
        setCandidate(parsed);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [results.length]);

  if (typeof document === "undefined") {
    return null;
  }

  if (restoredMsg != null) {
    return createPortal(
      <aside
        className={styles.banner}
        data-backup-recovery-done="true"
        role="status"
      >
        <div className={styles.header}>
          <span className={styles.title}>
            <Icon className={styles.icon} shape={mdiBackupRestore} />
            {restoredMsg}
          </span>
          <button
            type="button"
            className={styles.closeBtn}
            aria-label={isZh ? "关闭" : "Close"}
            onClick={() => {
              setRestoredMsg(null);
            }}
          >
            ×
          </button>
        </div>
      </aside>,
      getBottomRightToastContainer(),
    );
  }

  if (candidate == null || results.length > 0) {
    return null;
  }

  const count = candidate.rawResults.length;
  const hasSettings = candidate.rawSettings != null;
  const dateLabel = formatShortDate(candidate.exportedAt);

  const handleRestore = () => {
    const { imported, merged } = mergeBackupResults(
      results,
      candidate.rawResults,
    );
    if (imported.length > 0) {
      replaceResults(merged);
    }
    if (candidate.rawSettings != null) {
      updateSettings(new Settings(candidate.rawSettings));
    }
    dismissRecoveryBanner(candidate.exportedAt);
    setCandidate(null);
    setRestoredMsg(
      isZh
        ? imported.length > 0
          ? `已从本机硬盘备份恢复 ${imported.length} 条练习记录与个人设置！`
          : "已从本机硬盘备份恢复你的个人设置！"
        : imported.length > 0
          ? `Restored ${imported.length} typing records and your settings from local disk!`
          : "Restored your settings from local disk backup!",
    );
  };

  const handleDismiss = () => {
    dismissRecoveryBanner(candidate.exportedAt);
    setCandidate(null);
  };

  return createPortal(
    <aside
      className={styles.banner}
      data-backup-recovery-banner="true"
      role="status"
      aria-live="polite"
    >
      <div className={styles.header}>
        <span className={styles.title}>
          <Icon className={styles.icon} shape={mdiBackupRestore} />
          {isZh ? "检测到本机硬盘备份" : "Local Disk Backup Found"}
        </span>
        <button
          type="button"
          className={styles.closeBtn}
          aria-label={isZh ? "关闭" : "Dismiss"}
          onClick={handleDismiss}
        >
          ×
        </button>
      </div>
      <p className={styles.body}>
        {isZh
          ? `当前浏览器内无练习记录，但本机 KeyTrace 桌面端保存有${count > 0 ? ` ${count} 条练习记录` : ""}${count > 0 && hasSettings ? "与" : ""}${hasSettings ? "个人设置" : ""}${dateLabel ? `（${dateLabel}）` : ""}，是否一键恢复？`
          : `This browser has no local progress yet, but KeyTrace Desktop has a disk backup (${count > 0 ? `${count} lessons` : ""}${count > 0 && hasSettings ? " & " : ""}${hasSettings ? "settings" : ""}${dateLabel ? `, ${dateLabel}` : ""}). Restore now?`}
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryBtn}
          data-backup-recovery-restore="true"
          onClick={handleRestore}
        >
          {isZh ? "一键恢复" : "Restore now"}
        </button>
        <button
          type="button"
          className={styles.dismissBtn}
          data-backup-recovery-dismiss="true"
          onClick={handleDismiss}
        >
          {isZh ? "暂不恢复" : "Not now"}
        </button>
      </div>
    </aside>,
    getBottomRightToastContainer(),
  );
}
