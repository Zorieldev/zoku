import { memo, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Window } from "@tauri-apps/api/window";
import { getVersion } from "@tauri-apps/api/app";
import EyeMedallion from "./EyeMedallion";
import { CloseIcon } from "../icons";
import Tooltip from "../ui/Tooltip";
import styles from "./TitleBar.module.css";

function MinimizeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    >
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function MaximizeIcon({ maximized }) {
  if (maximized) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 8V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-3" />
        <rect x="4" y="8" width="12" height="12" rx="1.5" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
    </svg>
  );
}

export const TitleBar = memo(function TitleBar({ hideBrand = false } = {}) {
  const { t } = useTranslation();
  const [isMaximized, setIsMaximized] = useState(false);
  const [activeControl, setActiveControl] = useState(null);
  const [canHover, setCanHover] = useState(true);
  const [appVersion, setAppVersion] = useState("");
  const [windowInactive, setWindowInactive] = useState(false);
  const windowRef = useRef(null);

  useEffect(() => {
    const appWindow = Window.getCurrent();
    windowRef.current = appWindow;

    getVersion().then(setAppVersion).catch(console.error);

    let unlistenResize = null;
    let unlistenFocus = null;
    let mounted = true;

    const syncWindowState = async () => {
      try {
        const maximized = await appWindow.isMaximized();
        if (mounted) {
          setIsMaximized(maximized);
        }
      } catch {
        // La consulta de maximizado puede fallar durante el arranque de la
        // ventana; el estado se autocorrige en el próximo evento de Tauri.
      }
    };

    syncWindowState();

    appWindow
      .onResized(() => {
        syncWindowState();
      })
      .then((dispose) => {
        if (!mounted) {
          // El efecto ya se limpio antes de resolver: liberar el listener al
          // instante para no dejar suscripciones huerfanas (HMR / remount).
          dispose();
          return;
        }
        unlistenResize = dispose;
      })
      .catch(() => {});

    appWindow
      .listen("tauri://focus", () => {
        setActiveControl(null);
        setWindowInactive(false);
        syncWindowState();
      })
      .then((dispose) => {
        if (!mounted) {
          dispose();
          return;
        }
        unlistenFocus = dispose;
      })
      .catch(() => {});

    const clearPressedState = () => {
      setActiveControl(null);
    };

    const handleBlur = () => {
      setActiveControl(null);
      setCanHover(false);
      setWindowInactive(true);
    };

    const handleFocus = () => {
      setWindowInactive(false);
    };

    const handleMouseMove = () => {
      setCanHover(true);
    };

    window.addEventListener("mouseup", clearPressedState);
    window.addEventListener("pointerup", clearPressedState);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", clearPressedState);
    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      mounted = false;
      windowRef.current = null;
      window.removeEventListener("mouseup", clearPressedState);
      window.removeEventListener("pointerup", clearPressedState);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", clearPressedState);
      window.removeEventListener("mousemove", handleMouseMove);
      if (typeof unlistenResize === "function") unlistenResize();
      if (typeof unlistenFocus === "function") unlistenFocus();
    };
  }, []);

  const withWindow = async (action) => {
    const appWindow = windowRef.current ?? Window.getCurrent();
    windowRef.current = appWindow;

    try {
      await action(appWindow);
    } catch (error) {
      console.error("[TitleBar] window action failed", error);
    }
  };

  const handleMinimize = async () => {
    setActiveControl(null);
    setCanHover(false);
    await withWindow((appWindow) => appWindow.minimize());
  };

  const handleToggleMaximize = async () => {
    await withWindow(async (appWindow) => {
      setActiveControl(null);
      setCanHover(false);
      await appWindow.toggleMaximize();
      setIsMaximized(await appWindow.isMaximized());
    });
  };

  const handleClose = async () => {
    setActiveControl(null);
    setCanHover(false);
    await withWindow((appWindow) => appWindow.close());
  };

  const handleTitleBarDoubleClick = async () => {
    await handleToggleMaximize();
  };

  return (
    <header
      className={styles.titleBar}
      data-brandless={hideBrand ? "true" : undefined}
      data-window-inactive={windowInactive ? "true" : undefined}
      data-maximized={isMaximized ? "true" : undefined}
    >
      <div
        className={styles.brandRail}
        onDoubleClick={handleTitleBarDoubleClick}
      >
        {!hideBrand && (
          <>
            <EyeMedallion className={styles.brandEye} />

            <div className={styles.brandCopy}>
              <Tooltip content={t("titleBar.brandTitle")} position="bottom" className={styles.brandTooltip}>
                <strong className={styles.brandName} aria-label="Zoku">
                  <span className={styles.brandPrefix}>Zo</span>
                  <span className={styles.brandSuffix}>ku</span>
                </strong>
              </Tooltip>
              {appVersion && (
                <Tooltip content={t("titleBar.versionTitle", { version: appVersion })} position="bottom" className={styles.brandTooltip}>
                  <span className={styles.appVersion}>
                    v{appVersion}
                  </span>
                </Tooltip>
              )}
            </div>
          </>
        )}
      </div>

      <div className={styles.controls} data-hoverable={canHover}>
        <Tooltip content={t("titleBar.minimize")} position="bottom" className={styles.controlTooltip}>
          <button
            type="button"
            className={styles.controlButton}
            data-active={activeControl === "minimize"}
            onPointerDown={() => setActiveControl("minimize")}
            onPointerUp={() => setActiveControl(null)}
            onPointerLeave={() => setActiveControl(null)}
            onBlur={() => setActiveControl(null)}
            onClick={handleMinimize}
            aria-label={t("titleBar.minimize")}
          >
            <MinimizeIcon />
          </button>
        </Tooltip>

        <Tooltip content={isMaximized ? t("titleBar.restore") : t("titleBar.maximize")} position="bottom" className={styles.controlTooltip}>
          <button
            type="button"
            className={styles.controlButton}
            data-active={activeControl === "maximize"}
            onPointerDown={() => setActiveControl("maximize")}
            onPointerUp={() => setActiveControl(null)}
            onPointerLeave={() => setActiveControl(null)}
            onBlur={() => setActiveControl(null)}
            onClick={handleToggleMaximize}
            aria-label={isMaximized ? t("titleBar.restore") : t("titleBar.maximize")}
          >
            <MaximizeIcon maximized={isMaximized} />
          </button>
        </Tooltip>

        <Tooltip content={t("titleBar.close")} position="bottom" className={styles.controlTooltip}>
          <button
            type="button"
            className={`${styles.controlButton} ${styles.closeBtn}`}
            data-active={activeControl === "close"}
            onPointerDown={() => setActiveControl("close")}
            onPointerUp={() => setActiveControl(null)}
            onPointerLeave={() => setActiveControl(null)}
            onBlur={() => setActiveControl(null)}
            onClick={handleClose}
            aria-label={t("titleBar.close")}
          >
            <CloseIcon strokeWidth={1.75} />
          </button>
        </Tooltip>
      </div>
    </header>
  );
});

export default TitleBar;
