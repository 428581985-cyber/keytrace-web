import { Result, useResults } from "@keybr/result";
import { resultFromJson, type ResultJson } from "@keybr/result-io";
import { Button, Field, FieldList, Icon } from "@keybr/widget";
import { mdiDeleteForever, mdiDownload, mdiUpload } from "@mdi/js";
import { useRef } from "react";
import { useIntl } from "react-intl";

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
          title={formatMessage({
            id: "profile.download.description",
            defaultMessage: "Download all your typing data in JSON format.",
          })}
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
              ? "从导出的 typing-data.json 文件导入历史练习数据并自动去重合并。"
              : "Import typing history from a typing-data.json backup and merge automatically."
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
  return {
    handleDownloadData: () => {
      const json = JSON.stringify(results);
      const blob = new Blob([json], { type: "application/json" });
      download(blob, "typing-data.json");
    },
    handleImportData: async (file: File) => {
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        if (!Array.isArray(parsed)) {
          window.alert(
            isZh
              ? "文件格式不正确，请选择有效的 typing-data.json 文件。"
              : "Invalid file format. Please choose a valid typing-data.json file.",
          );
          return;
        }

        const seen = new Set(results.map(resultDedupKey));
        const imported: Result[] = [];
        for (const item of parsed) {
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

        if (imported.length === 0) {
          window.alert(
            isZh
              ? "未发现新的有效练习记录（可能已全部导入过）。"
              : "No new valid typing records found (they may already exist).",
          );
          return;
        }

        const merged = [...results, ...imported].sort(
          (a, b) => a.timeStamp - b.timeStamp,
        );
        replaceResults(merged);
        try {
          window.localStorage.removeItem("keybr.keytrace.lastSyncedTs");
        } catch {
          // Ignore storage restrictions.
        }
        window.alert(
          isZh
            ? `成功导入 ${imported.length} 条历史练习记录（当前共 ${merged.length} 条）。`
            : `Imported ${imported.length} typing records (${merged.length} total).`,
        );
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
