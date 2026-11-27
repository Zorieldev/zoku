import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CloseIcon } from "../../icons";
import { FieldLabel, OnboardingHelp, Segmented, SwitchRow } from "./OnboardingControls";
import styles from "./Onboarding.module.css";

export function StepPrefs({
  watchMarkingMode,
  watchProgressPercent,
  watchPercentOptions,
  hasLiveTracking = true,
  deleteToTrash,
  completionCleanupPrompt,
  closeBehavior,
  ratingMode,
  diaryCriteria,
  newCriterionName,
  isSaving,
  onChangeWatchMarkingMode,
  onChangeWatchProgressPercent,
  onChangeDeleteToTrash,
  onChangeCompletionCleanup,
  onChangeCloseBehavior,
  onChangeRatingMode,
  onRenameCriterion,
  onRemoveCriterion,
  onChangeNewCriterionName,
  onAddCriterion,
  onResetCriteria,
}) {
  const { t } = useTranslation();
  const [isAddingCriterion, setIsAddingCriterion] = useState(false);
  const newCriterionRef = useRef(null);

  const handleToggleAddCriterion = () => {
    if (isAddingCriterion) {
      onChangeNewCriterionName("");
      setIsAddingCriterion(false);
      return;
    }
    setIsAddingCriterion(true);
    requestAnimationFrame(() => {
      newCriterionRef.current?.focus();
    });
  };

  return (
    <div className={styles.prefsGroups}>
      <section className={styles.prefGroup} aria-labelledby="welcome-prefs-tracking">
        <FieldLabel id="welcome-prefs-tracking">{t("welcome.prefs.groupTracking")}</FieldLabel>
        <SwitchRow
          id="welcome-switch-autowatch"
          title={t("welcome.prefs.autoWatchSwitchTitle")}
          help={
            watchMarkingMode === "manual" ? t("welcome.prefs.manualWatchNote") : undefined
          }
          checked={watchMarkingMode === "automatic"}
          disabled={isSaving}
          onChange={(checked) => onChangeWatchMarkingMode(checked ? "automatic" : "manual")}
        >
          {watchMarkingMode === "automatic" && (
            <>
              <div className={styles.subControl}>
                <span className={styles.subLabel}>{t("config.playback.watchPercentTitle")}</span>
                <Segmented
                  size="sm"
                  label={t("config.playback.watchPercentTitle")}
                  value={watchProgressPercent}
                  disabled={isSaving}
                  options={watchPercentOptions.map((pct) => ({
                    value: pct,
                    label: `${pct}%`,
                    recommended: pct === 80,
                    recommendedLabel: t("welcome.prefs.recommendedWord"),
                  }))}
                  onChange={onChangeWatchProgressPercent}
                />
              </div>
              {!hasLiveTracking && (
                <p className={styles.estimatedNote}>
                  {t("welcome.prefs.noLiveTrackingNote")}
                </p>
              )}
            </>
          )}
        </SwitchRow>
      </section>

      <section
        className={`${styles.prefGroup} ${styles.groupDivider}`}
        aria-labelledby="welcome-prefs-files"
      >
        <FieldLabel id="welcome-prefs-files">{t("welcome.prefs.groupFiles")}</FieldLabel>
        <SwitchRow
          id="welcome-switch-trash"
          title={t("welcome.prefs.trashSwitchTitle")}
          help={!deleteToTrash ? t("welcome.prefs.trashOffHelp") : undefined}
          helpTone={deleteToTrash ? "default" : "warn"}
          checked={deleteToTrash}
          disabled={isSaving}
          onChange={onChangeDeleteToTrash}
        />
        <SwitchRow
          id="welcome-switch-cleanup"
          title={t("welcome.prefs.cleanupSwitchTitle")}
          help={
            completionCleanupPrompt === "all"
              ? t("welcome.prefs.cleanupSafetyNote")
              : undefined
          }
          checked={completionCleanupPrompt === "all"}
          disabled={isSaving}
          onChange={(checked) => onChangeCompletionCleanup(checked ? "all" : "never")}
        />
        <SwitchRow
          id="welcome-switch-tray"
          title={t("welcome.prefs.traySwitchTitle")}
          help={
            closeBehavior === "tray"
              ? t("welcome.prefs.trayOnHelp")
              : t("welcome.prefs.trayOffHelp")
          }
          checked={closeBehavior === "tray"}
          disabled={isSaving}
          onChange={(checked) => onChangeCloseBehavior(checked ? "tray" : "exit")}
        />
      </section>

      <section
        className={`${styles.prefGroup} ${styles.groupDivider}`}
        aria-labelledby="welcome-prefs-ratings"
      >
        <FieldLabel id="welcome-prefs-ratings">{t("welcome.prefs.groupRatings")}</FieldLabel>
        <SwitchRow
          id="welcome-switch-criteria"
          title={t("welcome.prefs.criteriaSwitchTitle")}
          help={ratingMode === "simple" ? t("welcome.prefs.simpleScoreNote") : undefined}
          checked={ratingMode === "criteria"}
          disabled={isSaving}
          onChange={(checked) => onChangeRatingMode(checked ? "criteria" : "simple")}
        >
          {ratingMode === "criteria" && (
            <div className={styles.criteriaBlock}>
              <div className={styles.criteriaChips}>
                {diaryCriteria.map((criterion, index) => (
                  <div key={criterion.id} className={styles.criterionChip}>
                    <input
                      type="text"
                      className={styles.criterionInput}
                      size={Math.max(String(criterion.name || "").length, 4)}
                      maxLength={24}
                      value={criterion.name}
                      aria-label={t("config.diary.criterionLabel", { index: index + 1 })}
                      disabled={isSaving}
                      onChange={(event) => onRenameCriterion(criterion.id, event.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.chipRemoveBtn}
                      disabled={isSaving || diaryCriteria.length <= 1}
                      aria-label={t("config.diary.removeCriterion", { name: criterion.name })}
                      onClick={() => onRemoveCriterion(criterion.id)}
                    >
                      <CloseIcon size={12} />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  className={styles.addChipBtn}
                  aria-expanded={isAddingCriterion}
                  disabled={isSaving}
                  onClick={handleToggleAddCriterion}
                >
                  {isAddingCriterion ? t("common.cancel") : t("welcome.prefs.addCriterionChip")}
                </button>
              </div>

              {isAddingCriterion && (
                <div className={styles.inlineAddForm}>
                  <input
                    ref={newCriterionRef}
                    type="text"
                    className={styles.compactInput}
                    maxLength={24}
                    value={newCriterionName}
                    placeholder={t("welcome.prefs.newCriterionPlaceholder")}
                    aria-label={t("config.diary.newCriterionLabel")}
                    disabled={isSaving}
                    onChange={(event) => onChangeNewCriterionName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        const added = onAddCriterion();
                        if (added) setIsAddingCriterion(false);
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        handleToggleAddCriterion();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.compactActionBtn}
                    disabled={isSaving || !newCriterionName.trim()}
                    onClick={() => {
                      const added = onAddCriterion();
                      if (added) setIsAddingCriterion(false);
                    }}
                  >
                    {t("welcome.prefs.addCriterionBtn")}
                  </button>
                </div>
              )}

              <div className={styles.criteriaFooter}>
                <button
                  type="button"
                  className={styles.linkBtn}
                  disabled={isSaving}
                  onClick={onResetCriteria}
                >
                  {t("welcome.prefs.resetCriteria")}
                </button>
              </div>
            </div>
          )}
        </SwitchRow>
      </section>

      <OnboardingHelp
        title={t("welcome.faq.step5.title")}
        items={t("welcome.faq.step5.items", { returnObjects: true })}
      />
    </div>
  );
}
