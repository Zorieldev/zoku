import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route } from "react-router-dom";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import "./App.css";
import { StoreProvider } from "./context/StoreContext";
import { AnimeProvider } from "./context/AnimeContext";
import { LibraryProvider } from "./context/LibraryContext";
import { PlaybackProvider } from "./context/PlaybackContext";
import { RatingProvider } from "./context/RatingContext";
import { TorrentProvider } from "./context/TorrentContext";
import { RecentAnimeProvider } from "./context/RecentAnimeContext";
import { UpdaterProvider } from "./context/UpdaterContext";
import Layout from "./components/layout/Layout";
import { TitleBar } from "./components/layout/TitleBar";
import { GlobalSync } from "./components/core/GlobalSync";
import { WelcomeSetupModal } from "./components/core/WelcomeSetupModal";
import UpdateModal from "./components/core/UpdateModal";
import LoadingSpinner from "./components/ui/LoadingSpinner";
import SettingsExitGuard, { UnsavedNavigationGuard } from "./components/core/SettingsExitGuard";
import { useStore } from "./hooks/useStore";

import { useBlockWebNavigation } from "./hooks/useBlockWebNavigation";

// Importaciones directas para evitar parpadeos
import Dashboard from "./pages/Dashboard";
import Discover from "./pages/Discover";
import AnimeDetails from "./pages/AnimeDetails";
import Recent from "./pages/Recent";
import Library from "./pages/Library";
import {
  ConfigurationPage,
  HistoryPage,
  StatsPage,
  TorrentRoutePage,
  preloadSidebarRoutes,
} from "./utils/lazyPages";

function AppShell() {
  const { t } = useTranslation();
  const { data, loading, loadError } = useStore();

  const isAutoOnboarding =
    !loading &&
    !loadError &&
    !data.settings?.onboardingComplete &&
    !data.settings?.onboardingDismissed;

  useEffect(() => {
    if (loading || isAutoOnboarding) return undefined;
    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(() => {
        preloadSidebarRoutes();
      }, { timeout: 1500 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timerId = window.setTimeout(() => {
      preloadSidebarRoutes();
    }, 250);
    return () => window.clearTimeout(timerId);
  }, [loading, isAutoOnboarding]);

  if (loading) {
    return (
      <div className="appBootShell">
        <TitleBar />
        <div className="appBootLoader" role="status" aria-busy="true">
          <LoadingSpinner size={48} label={t("common.loadingUpper")} />
        </div>
      </div>
    );
  }

  if (isAutoOnboarding) {
    return (
      <div className="appOnboardingShell">
        <TitleBar hideBrand />
        <WelcomeSetupModal />
      </div>
    );
  }

  return (
    <>
      <GlobalSync />
      <Layout />
      <UpdateModal />
    </>
  );
}

function AppLayout() {
  return (
    <PlaybackProvider>
      <SettingsExitGuard>
        <UpdaterProvider>
          <UnsavedNavigationGuard />
          <AppShell />
        </UpdaterProvider>
      </SettingsExitGuard>
    </PlaybackProvider>
  );
}

const router = createBrowserRouter(createRoutesFromElements(
  <Route path="/" element={<AppLayout />}>
    <Route index element={<Dashboard />} />
    <Route path="discover" element={<Discover />} />
    <Route path="library" element={<Library />} />
    <Route path="recent" element={<Recent />} />
    <Route path="history" element={<HistoryPage />} />
    <Route path="torrents" element={<TorrentRoutePage />} />
    <Route path="stats" element={<StatsPage />} />
    <Route path="configuration" element={<ConfigurationPage />} />
    <Route path="anime/:id/ratings" element={<AnimeDetails />} />
    <Route path="anime/:id" element={<AnimeDetails />} />
  </Route>
));

function App() {
  useBlockWebNavigation();

  return (
    <StoreProvider>
      <RatingProvider>
        <AnimeProvider>
          <TorrentProvider>
            <LibraryProvider>
              <RecentAnimeProvider>
                <RouterProvider router={router} />
              </RecentAnimeProvider>
            </LibraryProvider>
          </TorrentProvider>
        </AnimeProvider>
      </RatingProvider>
    </StoreProvider>
  );
}

export default App;
