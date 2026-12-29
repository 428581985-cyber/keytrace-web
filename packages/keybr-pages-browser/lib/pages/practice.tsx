import { PracticePage } from "@keybr/page-practice";
import { ResultLoader } from "@keybr/result-loader";
import { BackupOnboardingBanner } from "../BackupOnboardingBanner.tsx";
import { BackupRecoveryBanner } from "../BackupRecoveryBanner.tsx";

export default function Page() {
  return (
    <ResultLoader>
      <PracticePage />
      <BackupOnboardingBanner />
      <BackupRecoveryBanner />
    </ResultLoader>
  );
}
