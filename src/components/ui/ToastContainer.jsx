import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../hooks/useToast";
import { CloseIcon } from "../icons";
import { HudToastCard } from "./HudToastCard";
import { resolveToastDurationToken } from "./toastDuration";
import styles from "./ToastContainer.module.css";

const InfoIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10"></circle>
    <line x1="12" y1="16" x2="12" y2="12"></line>
    <line x1="12" y1="8" x2="12.01" y2="8"></line>
  </svg>
);

const SuccessIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
    <polyline points="22 4 12 14.01 9 11.01"></polyline>
  </svg>
);

const WarnIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
    <line x1="12" y1="9" x2="12" y2="13"></line>
    <line x1="12" y1="17" x2="12.01" y2="17"></line>
  </svg>
);

const ErrorIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10"></circle>
    <line x1="15" y1="9" x2="9" y2="15"></line>
    <line x1="9" y1="9" x2="15" y2="15"></line>
  </svg>
);

const typeConfig = {
  info: { icon: InfoIcon, key: "kickerInfo" },
  success: { icon: SuccessIcon, key: "kickerSuccess" },
  warn: { icon: WarnIcon, key: "kickerWarn" },
  error: { icon: ErrorIcon, key: "kickerError" },
};

const fallbackKeys = new WeakMap();
let fallbackSeq = 0;

function getToastKey(item) {
  if (item?.id) return item.id;
  if (item && typeof item === "object") {
    if (!fallbackKeys.has(item)) {
      fallbackKeys.set(item, `toast-fallback-${++fallbackSeq}`);
    }
    return fallbackKeys.get(item);
  }
  return String(item);
}

export const ToastContainer = memo(function ToastContainer() {
  const { t } = useTranslation();
  const { toast, toasts, hideToast, pauseToast, resumeToast } = useToast();
  const activeList = useMemo(
    () => (Array.isArray(toasts) ? toasts : toast ? [toast] : []),
    [toasts, toast],
  );

  const [renderedItems, setRenderedItems] = useState(() =>
    activeList.map((item) => ({ key: getToastKey(item), item, isExiting: false })),
  );
  const [runningActionKeys, setRunningActionKeys] = useState(() => new Set());
  const [isStackPaused, setIsStackPaused] = useState(false);

  const actionLocksRef = useRef(new Set());
  const hoverRef = useRef(false);
  const focusRef = useRef(false);
  const focusedElementRef = useRef(null);
  const exitTimeoutsRef = useRef(new Map());
  const activeKeysRef = useRef(new Set());
  const renderIdsRef = useRef(new Map());
  const renderSeqRef = useRef(0);

  const getStableRenderId = (key) => {
    if (!renderIdsRef.current.has(key)) {
      renderIdsRef.current.set(key, `toast-${++renderSeqRef.current}`);
    }
    return renderIdsRef.current.get(key);
  };

  activeKeysRef.current = new Set(activeList.map((item) => getToastKey(item)));

  useEffect(() => {
    const activeMap = new Map(activeList.map((item) => [getToastKey(item), item]));

    setRenderedItems((prev) => {
      const nextMap = new Map();

      for (const entry of prev) {
        const liveItem = activeMap.get(entry.key);
        if (liveItem) {
          const pendingExit = exitTimeoutsRef.current.get(entry.key);
          if (pendingExit) {
            clearTimeout(pendingExit);
            exitTimeoutsRef.current.delete(entry.key);
          }
          nextMap.set(entry.key, { key: entry.key, item: liveItem, isExiting: false });
        } else {
          nextMap.set(entry.key, { ...entry, isExiting: true });
          if (!exitTimeoutsRef.current.has(entry.key)) {
            const timer = setTimeout(() => {
              exitTimeoutsRef.current.delete(entry.key);
              renderIdsRef.current.delete(entry.key);
              setRenderedItems((current) => {
                const remaining = current.filter((curr) => curr.key !== entry.key);
                if (remaining.length === 0) {
                  hoverRef.current = false;
                  focusRef.current = false;
                  focusedElementRef.current = null;
                  setIsStackPaused(false);
                }
                return remaining;
              });
            }, 180);
            exitTimeoutsRef.current.set(entry.key, timer);
          }
        }
      }

      for (const item of activeList) {
        const key = getToastKey(item);
        if (!nextMap.has(key)) {
          nextMap.set(key, { key, item, isExiting: false });
        }
      }

      return Array.from(nextMap.values());
    });
  }, [activeList]);

  useEffect(() => {
    const timeouts = exitTimeoutsRef.current;
    return () => {
      timeouts.forEach((timer) => clearTimeout(timer));
      timeouts.clear();
    };
  }, []);

  useEffect(() => {
    if (focusRef.current && focusedElementRef.current && !focusedElementRef.current.isConnected) {
      focusRef.current = false;
      focusedElementRef.current = null;
      const paused = hoverRef.current || actionLocksRef.current.size > 0;
      setIsStackPaused(paused);
      if (paused) {
        pauseToast?.();
      } else {
        resumeToast?.();
      }
    }
  }, [renderedItems, pauseToast, resumeToast]);

  useEffect(() => {
    if (activeList.length > 0 && (hoverRef.current || focusRef.current || actionLocksRef.current.size > 0)) {
      pauseToast?.();
    }
  }, [activeList, pauseToast]);

  const handleClose = (entry, reason = "close") => {
    if (!entry || entry.isExiting) return;
    const targetKey = entry.key;

    setRenderedItems((prev) =>
      prev.map((curr) => (curr.key === targetKey ? { ...curr, isExiting: true } : curr)),
    );
    hideToast?.(entry.item?.id, reason);

    if (exitTimeoutsRef.current.has(targetKey)) {
      clearTimeout(exitTimeoutsRef.current.get(targetKey));
    }
    const timer = setTimeout(() => {
      exitTimeoutsRef.current.delete(targetKey);
      renderIdsRef.current.delete(targetKey);
      setRenderedItems((current) => {
        const remaining = current.filter((curr) => curr.key !== targetKey);
        if (remaining.length === 0) {
          hoverRef.current = false;
          focusRef.current = false;
          focusedElementRef.current = null;
          setIsStackPaused(false);
        }
        return remaining;
      });
    }, 180);
    exitTimeoutsRef.current.set(targetKey, timer);
  };

  const syncPausedState = () => {
    const paused = hoverRef.current || focusRef.current || actionLocksRef.current.size > 0;
    setIsStackPaused(paused);
    if (paused) {
      pauseToast?.();
    } else {
      resumeToast?.();
    }
  };

  const stackHandlers = {
    onMouseEnter: () => {
      hoverRef.current = true;
      syncPausedState();
    },
    onMouseLeave: () => {
      hoverRef.current = false;
      syncPausedState();
    },
    onFocus: (event) => {
      focusRef.current = true;
      focusedElementRef.current = event.target;
      syncPausedState();
    },
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        focusRef.current = false;
        focusedElementRef.current = null;
        syncPausedState();
      }
    },
  };

  const handleAction = async (entry) => {
    const action = entry?.item?.options?.action;
    if (!action || typeof action.onClick !== "function") return;
    if (actionLocksRef.current.has(entry.key)) return;

    actionLocksRef.current.add(entry.key);
    setRunningActionKeys(new Set(actionLocksRef.current));
    syncPausedState();

    try {
      await action.onClick();
      if (entry.item.options?.dismissOnAction !== false) {
        handleClose(entry, "action");
      }
    } catch (error) {
      console.error("[ToastContainer] Error executing toast action:", error);
    } finally {
      actionLocksRef.current.delete(entry.key);
      setRunningActionKeys(new Set(actionLocksRef.current));
      if (activeKeysRef.current.has(entry.key) || activeList.length > 0) {
        syncPausedState();
      } else {
        setIsStackPaused(hoverRef.current || focusRef.current);
      }
    }
  };

  if (renderedItems.length === 0) return null;

  return (
    <div className={styles.stack} {...stackHandlers}>
      {renderedItems.map((entry) => {
        const { item, isExiting } = entry;
        const isActionRunning = runningActionKeys.has(entry.key);
        const isRichCard = Boolean(item.options?.passive || item.options?.poster);
        const reactKey = getStableRenderId(entry.key);

        if (isRichCard) {
          return (
            <div
              key={reactKey}
              className={isExiting ? styles.toastExiting : styles.toastEntering}
            >
              <HudToastCard
                type="notification"
                tone={item.type || "info"}
                kicker={item.options?.kicker}
                title={item.options?.title || t("pages.hudToast.animeFallback")}
                status={item.message}
                subtitle={item.options?.subtitle || t("pages.hudToast.savedLocallyFallback")}
                poster={item.options?.poster}
                duration={item.duration ?? 3500}
                progressRevision={item.revision || 1}
                paused={isStackPaused || isActionRunning}
                action={
                  item.options?.action
                    ? {
                        label: item.options.action.label,
                        onClick: () => void handleAction(entry),
                      }
                    : undefined
                }
                actionDisabled={isActionRunning || isExiting}
                onClose={
                  item.options?.dismissible !== false
                    ? () => handleClose(entry)
                    : undefined
                }
                onCountdownEnd={() => handleClose(entry, "timeout")}
              />
            </div>
          );
        }

        const config = typeConfig[item.type] || typeConfig.info;
        const Icon = config.icon;
        const isError = item.type === "error";
        const durationToken = resolveToastDurationToken(item.duration, 4000);

        return (
          <div
            key={reactKey}
            className={`${styles.toast} ${styles[item.type] || styles.info} ${
              isExiting ? styles.toastExiting : styles.toastEntering
            } ${isStackPaused || isActionRunning ? styles.isPaused : ""}`.trim()}
            role={isError ? "alert" : "status"}
            aria-live={isError ? "assertive" : "polite"}
          >
            <div className={styles.mainBody}>
              <div className={styles.iconWrapper}>
                <Icon />
              </div>
              <div className={styles.content}>
                <div className={styles.topRow}>
                  <span className={styles.kicker}>
                    {item.options?.kicker || t(`pages.hudToast.${config.key}`)}
                  </span>
                  {item.options?.dismissible !== false && (
                    <button
                      type="button"
                      className={styles.closeBtn}
                      onClick={() => handleClose(entry)}
                      aria-label={t("pages.hudToast.closeAria")}
                    >
                      <CloseIcon size={13} />
                    </button>
                  )}
                </div>
                <span className={styles.message}>{item.message}</span>
              </div>
            </div>
            {item.options?.action && (
              <div className={styles.splitSide}>
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={() => void handleAction(entry)}
                  disabled={isActionRunning || isExiting}
                >
                  {item.options.action.label}
                </button>
              </div>
            )}
            <div className={styles.progressContainer} aria-hidden="true">
              <div
                key={item.revision || 1}
                className={styles.progressBar}
                data-duration={durationToken}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
});
