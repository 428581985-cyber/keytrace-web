import { PracticePage } from "@keybr/page-practice";
import { ResultLoader } from "@keybr/result-loader";
import { BackupRecoveryBanner } from "../BackupRecoveryBanner.tsx";

export default function Page() {
  return (
    <ResultLoader>
      <PracticePage />
      <BackupRecoveryBanner />
    </ResultLoader>
  );
}
