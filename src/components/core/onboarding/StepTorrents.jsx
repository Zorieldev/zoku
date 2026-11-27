import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircleIcon, CloseIcon, StarIcon } from "../../icons";
import { FansubProbeChoice } from "../../ui/FansubProbeChoice";
import { Tooltip } from "../../ui/Tooltip";
import { SUPPORTED_RESOLUTIONS } from "../../../constants";
import { FieldLabel, OnboardingHelp, Segmented } from "./OnboardingControls";
import styles from "./Onboarding.module.css";

export function StepTorrents({
  userLanguage,
  resolution,
  selectedFansubs,
  customFansubs,
  visibleFansubOptions,
  principalFansub,
  customFansubInput,
  isProbing,
  isSaving,
  probe,
  customInputRef,
  onPickTorrentLanguage,
  onChangeResolution,
  onToggleFansub,
  onSetPrincipalFansub,
  onChangeCustomFansubInput,
  onAddCustomFansub,
  onRemoveCustomFansub,
  onPickProbeCategory,
  onCancelProbe,
  onRetryProbe,
  onOpenExternalDownload,
  qbittorrentUrl,
}) {
  const { t } = useTranslation();
  const [isAddingFansub, setIsAddingFansub] = useState(false);

  const handleToggleAdd = () => {
    if (isAddingFansub) {
      onChangeCustomFansubInput("");
      onCancelProbe();
      setIsAddingFansub(false);
      return;
    }
    setIsAddingFansub(true);
    requestAnimationFrame(() => {
      customInputRef.current?.focus();
    });
  };

  return (
    <div className={styles.stepStackCompact}>
      <div className={styles.fieldGrid}>
        <div className={styles.fieldGroup}>
          <FieldLabel id="welcome-torrent-lang-label">{t("welcome.torrents.subsLabel")}</FieldLabel>
          <Segmented
            labelId="welcome-torrent-lang-label"
            value={userLanguage}
            disabled={isSaving}
            options={[
              { value: "es", label: t("welcome.langCardEsTitle") },
              { value: "en", label: t("welcome.langCardEnTitle") },
            ]}
            onChange={onPickTorrentLanguage}
          />
        </div>

        <div className={styles.fieldGroup}>
          <FieldLabel id="welcome-resolution-label">{t("welcome.torrents.qualityLabel")}</FieldLabel>
          <Segmented
            labelId="welcome-resolution-label"
            value={resolution}
            disabled={isSaving}
            options={SUPPORTED_RESOLUTIONS.map((res) => ({
              value: res,
              label: res || t("config.torrents.resolutionNone"),
              recommended: res === "1080p",
              recommendedLabel: t("welcome.torrents.recommendedShort"),
            }))}
            onChange={onChangeResolution}
          />
        </div>
      </div>

      {resolution === "" && (
        <p className={styles.yellowHint}>
          <AlertCircleIcon size={14} />
          <span>{t("config.torrents.resolutionNoneHint")}</span>
        </p>
      )}

      <div className={styles.fieldGroup}>
        <FieldLabel>{t("welcome.torrents.fansubsLabel")}</FieldLabel>

        <div className={styles.chipGroup}>
          {visibleFansubOptions.map((name) => {
            const isSelected = selectedFansubs.some(
              (entry) => entry.toLowerCase() === name.toLowerCase(),
            );
            const isPrincipal = Boolean(
              isSelected && principalFansub && principalFansub.toLowerCase() === name.toLowerCase(),
            );
            const isCustom = customFansubs.some(
              (entry) => entry.toLowerCase() === name.toLowerCase(),
            );

            return (
              <div
                key={name}
                className={styles.fansubChip}
                data-selected={isSelected ? "true" : "false"}
              >
                <button
                  type="button"
                  className={styles.fansubNameBtn}
                  aria-pressed={isSelected}
                  disabled={isSaving}
                  onClick={() => onToggleFansub(name)}
                >
                  {name}
                </button>

                {isSelected && (
                  <Tooltip content={t("welcome.principalFansub")}>
                    <button
                      type="button"
                      className={styles.starBtn}
                      data-active={isPrincipal ? "true" : "false"}
                      aria-label={t("welcome.torrents.setPrincipalAria", { name })}
                      aria-pressed={isPrincipal}
                      disabled={isSaving}
                      onClick={() => onSetPrincipalFansub(name)}
                    >
                      <StarIcon size={12} fill={isPrincipal ? "currentColor" : "none"} />
                    </button>
                  </Tooltip>
                )}

                {isCustom && (
                  <button
                    type="button"
                    className={styles.chipRemoveBtn}
                    aria-label={t("welcome.removeCustomFansub", { name })}
                    disabled={isSaving}
                    onClick={() => onRemoveCustomFansub(name)}
                  >
                    <CloseIcon size={12} />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            className={styles.addChipBtn}
            aria-expanded={isAddingFansub}
            disabled={isSaving}
            onClick={handleToggleAdd}
          >
            {isAddingFansub ? t("common.cancel") : t("welcome.torrents.addChip")}
          </button>
        </div>

        {isAddingFansub && (
          <div className={styles.fieldGroup}>
            <div className={styles.inlineAddForm}>
              <input
                ref={customInputRef}
                type="text"
                className={styles.compactInput}
                value={customFansubInput}
                placeholder={t("welcome.customFansubPlaceholder")}
                aria-label={t("welcome.customFansubPlaceholder")}
                disabled={isSaving || isProbing}
                onChange={(event) => onChangeCustomFansubInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onAddCustomFansub();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    handleToggleAdd();
                  }
                }}
              />
              <button
                type="button"
                className={styles.compactActionBtn}
                disabled={isSaving || isProbing || !customFansubInput.trim()}
                onClick={onAddCustomFansub}
              >
                {t("welcome.torrents.addConfirmBtn")}
              </button>
            </div>
            <FansubProbeChoice
              probe={probe}
              onPick={onPickProbeCategory}
              onCancel={onCancelProbe}
              onRetry={onRetryProbe}
            />
          </div>
        )}

        {selectedFansubs.length === 0 ? (
          <p className={styles.inlineError} role="alert">
            {t("welcome.torrents.noneSelected")}
          </p>
        ) : (
          <p className={styles.mutedHint}>{t("welcome.torrents.principalHint")}</p>
        )}
      </div>

      <div className={styles.clientStrip}>
        <div className={styles.clientCopy}>
          <span className={styles.clientTitle}>{t("welcome.torrents.noClient")}</span>
          <p className={styles.clientDesc}>{t("welcome.torrents.noClientAnswer")}</p>
          <p className={styles.clientHint}>{t("welcome.torrents.qbHint")}</p>
        </div>
        <button
          type="button"
          className={styles.linkBtn}
          disabled={isSaving}
          onClick={(event) => void onOpenExternalDownload(event, qbittorrentUrl)}
        >
          <span>{t("welcome.torrents.downloadQbit")}</span>
          <span aria-hidden="true">↗</span>
        </button>
      </div>

      <OnboardingHelp
        title={t("welcome.faq.step4.title")}
        items={t("welcome.faq.step4.items", { returnObjects: true })}
      />
    </div>
  );
}
