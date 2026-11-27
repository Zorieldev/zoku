import { useEffect, useMemo, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import PropTypes from "prop-types";
import { formatLastUpdated, formatExactDateTime } from "../../utils/dateFormat";
import styles from "./SyncStatusBadge.module.css";

export function SyncStatusBadge({
  timestamp,
  lastSync,
  onRefresh,
  isRefreshing = false,
  isSyncing = false,
  variant = "sidebar",
  compact = false,
  status = "synced",
  label,
  refreshTitle,
  alwaysIncludeTime = true,
  showLed = true,
  tooltipContent,
  className = "",
}) {
  const { t } = useTranslation();
  const resolvedLabel = label === undefined ? t("common.metadata", { defaultValue: "METADATOS" }) : label;
  const resolvedRefreshTitle = refreshTitle ?? t("pages.syncBadge.refreshDefault");
  const effectiveTimestamp = timestamp ?? lastSync;
  const effectiveRefreshing = Boolean(isRefreshing || isSyncing);
  const effectiveVariant = compact ? "compact" : variant;

  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const handleRefreshClick = useCallback(
    (event) => {
      event.stopPropagation();
      if (effectiveRefreshing || status === "offline") return;
      if (onRefresh) {
        onRefresh();
      }
    },
    [effectiveRefreshing, onRefresh, status]
  );

  const formattedTime = useMemo(() => {
    void tick;
    return formatLastUpdated(effectiveTimestamp, new Date(), { alwaysIncludeTime });
  }, [effectiveTimestamp, alwaysIncludeTime, tick]);
  const exactTime = useMemo(() => formatExactDateTime(effectiveTimestamp), [effectiveTimestamp]);

  const tooltipText = useMemo(() => {
    if (!exactTime) {
      if (status === "offline") return t("pages.syncBadge.offlineNoData");
      if (status === "local") return t("pages.syncBadge.localNoData");
      return t("pages.syncBadge.noSyncData");
    }
    if (status === "offline") {
      return t("pages.syncBadge.offlineWithDate", { date: exactTime });
    }
    if (status === "local") {
      return t("pages.syncBadge.localWithDate", { date: exactTime });
    }
    return t("pages.syncBadge.syncedWithDate", { date: exactTime });
  }, [exactTime, status, t]);

  const statusClass = styles[`status-${status}`] || styles["status-synced"];

  // debt: [test-contract] -> preservar title en el DOM para la suite de pruebas SyncStatusBadge.test.jsx
  return (
    <div
      className={`${styles.container} ${styles[`variant-${effectiveVariant}`] || ""} ${statusClass} ${className}`.trim()}
      role="status"
      title={typeof tooltipContent === "string" ? tooltipContent : tooltipText}
      aria-label={resolvedLabel ? `${resolvedLabel}: ${formattedTime}` : formattedTime}
    >
      {showLed && effectiveVariant !== "sidebar" && (
        <span
          className={`${styles.led} ${effectiveRefreshing ? styles.ledSyncing : ""}`}
          aria-hidden="true"
        />
      )}

      <div className={styles.info}>
        {resolvedLabel && <span className={styles.label}>{resolvedLabel}</span>}
        <span className={styles.time} key={formattedTime}>
          {formattedTime}
        </span>
      </div>

      {onRefresh && (
        <button
          className={`${styles.btn} ${effectiveRefreshing ? styles.btnSpin : ""}`.trim()}
          onClick={handleRefreshClick}
          disabled={effectiveRefreshing || status === "offline"}
          aria-label={effectiveRefreshing ? t("pages.syncBadge.syncingAria") : resolvedRefreshTitle}
          title={status === "offline" ? t("pages.syncBadge.offlineTitle") : resolvedRefreshTitle}
          type="button"
        >
          <svg
            className={styles.refreshIcon}
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
        </button>
      )}

      {tooltipContent && typeof tooltipContent !== "string" && tooltipContent}
    </div>
  );
}

SyncStatusBadge.propTypes = {
  timestamp: PropTypes.oneOfType([PropTypes.string, PropTypes.number, PropTypes.instanceOf(Date)]),
  lastSync: PropTypes.oneOfType([PropTypes.string, PropTypes.number, PropTypes.instanceOf(Date)]),
  onRefresh: PropTypes.func,
  isRefreshing: PropTypes.bool,
  isSyncing: PropTypes.bool,
  variant: PropTypes.oneOf(["sidebar", "compact", "inline"]),
  compact: PropTypes.bool,
  status: PropTypes.oneOf(["synced", "local", "offline"]),
  label: PropTypes.string,
  refreshTitle: PropTypes.string,
  alwaysIncludeTime: PropTypes.bool,
  showLed: PropTypes.bool,
  tooltipContent: PropTypes.node,
  className: PropTypes.string,
};
