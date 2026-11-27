import { useTranslation } from "react-i18next";
import { FieldLabel, OnboardingHelp, Segmented } from "./OnboardingControls";
import styles from "./Onboarding.module.css";

export function StepLanguage({
  activeUiLang,
  titleLanguage,
  isSaving,
  onChangeUiLang,
  onChangeTitleLang,
}) {
  const { t } = useTranslation();

  return (
    <div className={styles.stepStack}>
      <div className={styles.fieldGroup}>
        <FieldLabel id="welcome-ui-lang-label">{t("welcome.uiLanguageAria")}</FieldLabel>
        <Segmented
          labelId="welcome-ui-lang-label"
          value={activeUiLang}
          fullWidth
          disabled={isSaving}
          options={[
            { value: "es", label: t("welcome.langStep.esTitle") },
            { value: "en", label: t("welcome.langStep.enTitle") },
          ]}
          onChange={(nextLang) => void onChangeUiLang(nextLang)}
        />
      </div>

      <div className={styles.fieldGroup}>
        <FieldLabel id="welcome-title-lang-label">{t("welcome.titleLang.label")}</FieldLabel>
        <Segmented
          labelId="welcome-title-lang-label"
          value={titleLanguage}
          fullWidth
          disabled={isSaving}
          options={[
            { value: "romaji", label: t("welcome.titleLang.romaji") },
            { value: "english", label: t("welcome.titleLang.english") },
          ]}
          onChange={onChangeTitleLang}
        />
        <p className={styles.exampleLine}>
          {t("welcome.titleLang.examplePrefix")}{" "}
          <span className={styles.exampleTitle}>
            {titleLanguage === "english" ? "Attack on Titan" : "Shingeki no Kyojin"}
          </span>
        </p>
      </div>

      <p className={styles.noteLine}>{t("welcome.langStep.changeableHint")}</p>

      <OnboardingHelp
        title={t("welcome.faq.step1.title")}
        items={t("welcome.faq.step1.items", { returnObjects: true })}
      />
    </div>
  );
}
