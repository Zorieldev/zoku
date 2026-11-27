import { useTranslation } from "react-i18next";
import styles from "./Onboarding.module.css";

export function StepReview({ rows, isSaving, onGoToStep }) {
  const { t } = useTranslation();

  return (
    <div className={styles.stepStackCompact}>
      <dl className={styles.reviewList}>
        {rows.map((row) => (
          <div key={row.step} className={styles.reviewRow}>
            <dt className={styles.reviewLabel}>{row.label}</dt>
            <dd className={styles.reviewValue}>{row.value}</dd>
            <button
              type="button"
              className={styles.linkBtn}
              aria-label={`${t("welcome.review.editBtn")} ${row.label}`}
              disabled={isSaving}
              onClick={() => onGoToStep(row.step)}
            >
              {t("welcome.review.editBtn")}
            </button>
          </div>
        ))}
      </dl>

      <div className={styles.nextStepNote}>
        <span className={styles.nextStepTitle}>{t("welcome.review.whatHappensTitle")}</span>
        <p className={styles.nextStepBody}>{t("welcome.review.whatHappensBody")}</p>
      </div>
    </div>
  );
}
