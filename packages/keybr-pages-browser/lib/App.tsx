import { ErrorHandler } from "@keybr/debug";
import {
  getPageData,
  LoadingProgress,
  PageDataContext,
  Pages,
  Root,
} from "@keybr/pages-shared";
import { useKeyTraceBridgeAvailable } from "@keybr/result-loader";
import { SettingsLoader } from "@keybr/settings-loader";
import { querySelector } from "@keybr/widget";
import { lazy, Suspense, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { useIntl } from "react-intl";
import { BrowserRouter, Route, Routes } from "react-router";
import { IntlLoader } from "./loader/IntlLoader.tsx";
import { Template } from "./Template.tsx";
import { ThemeProvider } from "./themes/ThemeProvider.tsx";
import { Title } from "./Title.tsx";

export function main() {
  const container =
    document.querySelector(Root.selector) ?? querySelector("#root");
  createRoot(container).render(<App />);
}

const HelpPage = lazy(() => import("./pages/help.tsx"));
const KeytracePage = lazy(() => import("./pages/keytrace.tsx"));
const PracticePage = lazy(() => import("./pages/practice.tsx"));
const ProfilePage = lazy(() => import("./pages/profile.tsx"));

function sendHostedAppVisitBeacon(): void {
  try {
    if (
      typeof window === "undefined" ||
      window.location.hostname.toLowerCase() !== "app.keytrace.me"
    ) {
      return;
    }
    if (window.location.search.includes("notrack=1")) {
      window.localStorage.setItem("kt_notrack", "1");
      return;
    }
    if (window.localStorage.getItem("kt_notrack") === "1") return;
    let anonId = window.localStorage.getItem("kt_anon_id");
    if (!anonId || !/^[a-zA-Z0-9_-]{8,36}$/.test(anonId)) {
      const rand =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
          : `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      anonId = `u_${rand}`;
      window.localStorage.setItem("kt_anon_id", anonId);
    }
    const payload = JSON.stringify({
      anon_id: anonId,
      host: "app.keytrace.me",
      event: "app_visit",
      ref: document.referrer || "",
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(
        "https://keytrace.me/api/t",
        new Blob([payload], { type: "text/plain" }),
      );
    }
  } catch {
    // Best-effort anonymous visit beacon on hosted demo only
  }
}

export function App() {
  const pageData = getPageData();
  const connected = useKeyTraceBridgeAvailable();
  useEffect(() => {
    sendHostedAppVisitBeacon();
  }, []);
  const value = useMemo(
    () => (connected ? { ...pageData, keytraceAvailable: true } : pageData),
    [pageData, connected],
  );
  return (
    <PageDataContext.Provider value={value}>
      <ErrorHandler>
        <IntlLoader>
          <SettingsLoader>
            <ThemeProvider>
              <PageRoutes />
            </ThemeProvider>
          </SettingsLoader>
        </IntlLoader>
      </ErrorHandler>
    </PageDataContext.Provider>
  );
}

function PageRoutes() {
  const { locale } = useIntl();
  return (
    <BrowserRouter basename={Pages.intlBase(locale)}>
      <Routes>
        <Route
          index={true}
          path={Pages.practice.path}
          element={
            <Template path={Pages.practice.path}>
              <Title page={Pages.practice} />
              <Suspense fallback={<LoadingProgress />}>
                <PracticePage />
              </Suspense>
            </Template>
          }
        />
        <Route
          path={Pages.help.path}
          element={
            <Template path={Pages.help.path}>
              <Title page={Pages.help} />
              <Suspense fallback={<LoadingProgress />}>
                <HelpPage />
              </Suspense>
            </Template>
          }
        />
        <Route
          path={Pages.profile.path}
          element={
            <Template path={Pages.profile.path}>
              <Title page={Pages.profile} />
              <Suspense fallback={<LoadingProgress />}>
                <ProfilePage />
              </Suspense>
            </Template>
          }
        />
        <Route
          path={`${Pages.profile.path}/:userId`}
          element={
            <Template path={Pages.profile.path}>
              <Title page={Pages.profile} />
              <Suspense fallback={<LoadingProgress />}>
                <ProfilePage />
              </Suspense>
            </Template>
          }
        />
        <Route
          path={Pages.keytrace.path}
          element={
            <Template path={Pages.keytrace.path}>
              <Title page={Pages.keytrace} />
              <Suspense fallback={<LoadingProgress />}>
                <KeytracePage />
              </Suspense>
            </Template>
          }
        />
        <Route
          path="*"
          element={
            <Template path={Pages.practice.path}>
              <Title page={Pages.practice} />
              <Suspense fallback={<LoadingProgress />}>
                <PracticePage />
              </Suspense>
            </Template>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
