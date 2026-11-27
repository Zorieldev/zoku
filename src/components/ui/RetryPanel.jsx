import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircleIcon, RefreshIcon } from "../icons";
import styles from "./RetryPanel.module.css";

function RetryPanel({ message, onRetry, compact = false }) {
  const { t } = useTranslation();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await onRetry?.();
    } catch {
      // El error se maneja en el caller.
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className={`${styles.panel} ${compact ? styles.compact : ""}`} role="alert" aria-live="assertive">
      <div className={styles.iconWrap}>
        <AlertCircleIcon size={26} className={styles.icon} />
      </div>

      <div className={styles.textBlock}>
        <span className={styles.label}>{t("common.connectionErrorUpper")}</span>
        <p className={styles.message}>{message || t("common.connectionErrorFallback")}</p>
      </div>

      <button
        type="button"
        className={`${styles.retryBtn} ${retrying ? styles.retrying : ""}`}
        onClick={handleRetry}
        disabled={retrying}
      >
        <RefreshIcon
          size={15}
          className={`${styles.retryIcon} ${retrying ? styles.spinning : ""}`}
        />
        <span>{retrying ? t("common.retryingUpper") : t("common.retryUpper")}</span>
      </button>
    </div>
  );
}

export default RetryPanel;
