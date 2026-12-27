import { Result, useResults } from "@keybr/result";
import { resultFromJson, type ResultJson } from "@keybr/result-io";
import { Settings, useSettings } from "@keybr/settings";
import { Button, Field, FieldList, Icon } from "@keybr/widget";
import { mdiDeleteForever, mdiDownload, mdiUpload } from "@mdi/js";
import { useRef } from "react";
import { useIntl } from "react-intl";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

export type KeyTraceBackupFile = {
  readonly version: 2;
  readonly exportedAt: string;
  readonly results: readonly Result[];
  readonly settings: Record<string, unknown>;
};

export function parseBackupPayload(parsed: unknown): {
  readonly rawResults: readonly unknown[];
  readonly rawSettings: Record<string, unknown> | null;
} | null {
  if (Array.isArray(parsed)) {
    return { rawResults: parsed, rawSettings: null };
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
    rawResults: hasResults ? (parsed.results as readonly unknown[]) : [],
    rawSettings: hasSettings
      ? (parsed.settings as Record<string, unknown>)
      : null,
  };
}

export function FooterSection() {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { handleDownloadData, handleImportData, handleResetData } =
    useCommands();

  return (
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
  );
}

function resultDedupKey(result: Result): string {
  return `${result.layout.id}:${result.textType.id}:${result.timeStamp}:${result.length}`;
}

function useCommands() {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { results, replaceResults, clearResults } = useResults();
  const { settings, updateSettings } = useSettings();
  return {
    handleDownloadData: () => {
      const payload: KeyTraceBackupFile = {
        version: 2,
        exportedAt: new Date().toISOString(),
        results,
        settings: settings.toJSON(),
      };
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      download(blob, "keytrace-backup.json");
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

        const seen = new Set(results.map(resultDedupKey));
        const imported: Result[] = [];
        for (const item of backup.rawResults) {
          if (item == null || typeof item !== "object") {
            continue;
          }
          const result = resultFromJson(item as ResultJson);
          if (result != null && Result.isValid(result)) {
            const key = resultDedupKey(result);
            if (!seen.has(key)) {
              seen.add(key);
              imported.push(result);
            }
          }
        }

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
          const merged = [...results, ...imported].sort(
            (a, b) => a.timeStamp - b.timeStamp,
          );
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
