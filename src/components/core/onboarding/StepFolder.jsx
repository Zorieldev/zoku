import { useTranslation } from "react-i18next";
import { CheckIcon, FolderIcon } from "../../icons";
import { FieldLabel, OnboardingHelp } from "./OnboardingControls";
import styles from "./Onboarding.module.css";

export function StepFolder({ folderPath, isSaving, onPickFolder, cleanDisplayPath }) {
  const { t } = useTranslation();
  const hasFolder = Boolean(folderPath);

  return (
    <div className={styles.stepStack}>
      <div className={styles.fieldGroup}>
        <FieldLabel>{t("welcome.folder.fieldLabel")}</FieldLabel>
        <button
          type="button"
          className={styles.folderTile}
          data-filled={hasFolder ? "true" : "false"}
          disabled={isSaving}
          onClick={() => void onPickFolder()}
        >
          <FolderIcon size={20} className={styles.folderIcon} />
          {hasFolder ? (
            <>
              <span className={styles.folderPath}>{cleanDisplayPath(folderPath)}</span>
              <span className={styles.folderOk} aria-hidden="true">
                <CheckIcon size={16} />
              </span>
              <span className={styles.folderAction}>{t("welcome.folder.change")}</span>
            </>
          ) : (
            <span>{t("welcome.selectFolder")}</span>
          )}
        </button>
        <p className={styles.noteLine}>{t("welcome.folder.note")}</p>
      </div>

      <OnboardingHelp
        title={t("welcome.faq.step2.title")}
        items={t("welcome.faq.step2.items", { returnObjects: true })}
      />
    </div>
  );
}
