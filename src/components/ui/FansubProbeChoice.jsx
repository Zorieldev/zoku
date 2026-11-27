import { useTranslation } from "react-i18next";
import styles from "./FansubProbeChoice.module.css";

export function FansubProbeChoice({ probe, onPick, onCancel, onRetry }) {
  const { t } = useTranslation();

  if (!probe || probe.status === "idle") {
    return null;
  }

  const { status, name = "", options = [] } = probe;

  if (status === "probing") {
    return (
      <p className={styles.status} role="status">
        {t("pages.modals.fansubProbe.searching", { name })}
      </p>
    );
  }

  if (status === "empty") {
    return (
      <p className={styles.message} role="status">
        {t("pages.modals.fansubProbe.empty", { name })}
      </p>
    );
  }

  if (status === "error") {
    return (
      <div className={`${styles.message} ${styles.messageError}`} role="alert">
        <span>{t("pages.modals.fansubProbe.error", { name })}</span>
        <button type="button" className={styles.actionBtn} onClick={onRetry}>
          {t("pages.modals.fansubProbe.retry")}
        </button>
      </div>
    );
  }

  if (status === "choose") {
    return (
      <div className={styles.choice}>
        <p className={styles.chooseTitle}>
          {t("pages.modals.fansubProbe.chooseTitle", { name })}
        </p>
        <div className={styles.optionsGrid}>
          {options.map((option) => (
            <button
              type="button"
              key={option.category}
              className={styles.option}
              onClick={() => onPick(option.category)}
            >
              <span className={styles.optionTitle}>
                {option.category === "1_3"
                  ? t("pages.modals.fansubProbe.spanish")
                  : t("pages.modals.fansubProbe.english")}
              </span>
              <span className={styles.optionCount}>
                {option.count >= 75
                  ? t("pages.modals.fansubProbe.resultsMany")
                  : t("pages.modals.fansubProbe.results", { count: option.count })}
              </span>
              {Array.isArray(option.samples) && option.samples.length > 0 && (
                <span className={styles.samples}>
                  {option.samples.map((sample, index) => (
                    <span
                      key={`${option.category}-${index}`}
                      className={styles.sampleItem}
                    >
                      {sample}
                    </span>
                  ))}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className={styles.choiceFooter}>
          <button type="button" className={styles.actionBtn} onClick={onCancel}>
            {t("pages.modals.fansubProbe.cancel")}
          </button>
        </div>
      </div>
    );
  }

  return null;
}

export default FansubProbeChoice;
