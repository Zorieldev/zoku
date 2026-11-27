import { useTranslation } from "react-i18next";
import { CheckIcon, RefreshIcon } from "../../icons";
import { Tooltip } from "../../ui/Tooltip";
import {
  getOtherPlayerLabel,
  getOtherPlayerOptionKey,
  normalizePlayerExecutablePath,
} from "../../../utils/playerDetection";
import { FieldLabel, OnboardingHelp } from "./OnboardingControls";
import styles from "./Onboarding.module.css";

function toSafeDomId(value) {
  return String(value || "").replace(/[^a-zA-Z0-9_-]+/g, "-");
}

export function StepPlayer({
  catalog,
  playerConfig,
  detectedPlayers,
  installedOtherPlayers = [],
  hasValidPlayer,
  isResolvingPlayer,
  isSaving,
  isOtherPlayerSelected,
  onScanPlayers,
  onSelectKnownCard,
  onSelectInstalledOtherPlayer,
  onSelectOtherPlayerCard,
  onPickManualExecutable,
  onOpenExternalDownload,
  cleanDisplayPath,
}) {
  const { t } = useTranslation();
  const refreshLabel = isResolvingPlayer ? t("welcome.searching") : t("welcome.redetectInstalled");
  const activeOptionKey = hasValidPlayer ? getOtherPlayerOptionKey(playerConfig) : "";
  const candidateOtherName = isOtherPlayerSelected ? getOtherPlayerLabel(playerConfig) : "";
  const activeOtherName =
    candidateOtherName && candidateOtherName !== t("welcome.players.otherName")
      ? candidateOtherName
      : "";

  const handleRadioKeyDown = (event) => {
    if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(event.key)) return;
    const group = event.currentTarget.closest('[role="radiogroup"]');
    if (!group) return;
    const radios = Array.from(group.querySelectorAll('[role="radio"]:not(:disabled)'));
    const currentIndex = radios.indexOf(event.currentTarget);
    if (currentIndex < 0 || radios.length === 0) return;
    event.preventDefault();
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
    const nextRadio = radios[(currentIndex + step + radios.length) % radios.length];
    nextRadio?.focus();
    if (nextRadio?.dataset.autoSelectOnArrow === "true") {
      nextRadio.click();
    }
  };

  return (
    <div className={styles.stepStackCompact}>
      <div className={styles.fieldGroup}>
        <div className={styles.fieldHeaderRow}>
          <FieldLabel id="welcome-player-group-label">{t("welcome.players.fieldLabel")}</FieldLabel>
          <Tooltip content={refreshLabel}>
            <button
              type="button"
              className={styles.iconBtn}
              aria-label={refreshLabel}
              disabled={isResolvingPlayer || isSaving}
              onClick={() => void onScanPlayers()}
            >
              <RefreshIcon size={14} className={isResolvingPlayer ? styles.spin : undefined} />
              {isResolvingPlayer && (
                <span className={styles.iconBtnLabel}>{t("welcome.searching")}</span>
              )}
            </button>
          </Tooltip>
        </div>

        <div
          className={styles.radioList}
          role="radiogroup"
          aria-labelledby="welcome-player-group-label"
        >
          {catalog.map((item) => {
            const detected = detectedPlayers[item.key];
            const isDetected = Boolean(detected?.executablePath);
            const isSelected = Boolean(hasValidPlayer && playerConfig?.key === item.key);
            const tagId = `welcome-player-${toSafeDomId(item.key)}-tag`;

            return (
              <div
                key={item.key}
                className={styles.choiceRow}
                data-selected={isSelected ? "true" : "false"}
              >
                <div className={styles.choiceRowMain}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={item.name}
                    aria-describedby={tagId}
                    data-auto-select-on-arrow={isDetected ? "true" : "false"}
                    className={styles.choiceRadioBtn}
                    disabled={isResolvingPlayer || isSaving}
                    onKeyDown={handleRadioKeyDown}
                    onClick={() => void onSelectKnownCard(item)}
                  >
                    <span className={styles.radioDot} aria-hidden="true" />
                    <span className={styles.choiceCopy}>
                      <span className={styles.choiceTitleRow}>
                        <span className={styles.choiceTitle}>{item.name}</span>
                        {item.key === "mpv" && (
                          <span className={styles.recBadge}>
                            {t("welcome.players.recommendedBadge")}
                          </span>
                        )}
                        {item.key === "mpc" && (
                          <span className={styles.compatBadge}>
                            {t("welcome.players.exactTrackingBadge")}
                          </span>
                        )}
                      </span>
                      <span id={tagId} className={styles.choiceTag}>{t(item.tagKey)}</span>
                    </span>
                  </button>

                  <div className={styles.choiceRight}>
                    {isDetected ? (
                      <span className={styles.detectedPill}>
                        <CheckIcon size={13} />
                        <span>{t("welcome.players.detected")}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={styles.linkBtn}
                        disabled={isSaving}
                        onClick={(event) => void onOpenExternalDownload(event, item.officialUrl)}
                      >
                        <span>{t("welcome.players.download")}</span>
                        <span aria-hidden="true">↗</span>
                      </button>
                    )}
                  </div>
                </div>

                {isSelected && (playerConfig?.executablePath || item.key === "mpc") && (
                  <div className={styles.choiceDetails}>
                    {playerConfig?.executablePath && (
                      <p className={styles.choicePath}>
                        {cleanDisplayPath(playerConfig.executablePath)}
                      </p>
                    )}
                    {item.key === "mpc" && (
                      <p className={styles.mpcNote}>{t("welcome.players.mpcHowTo")}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {installedOtherPlayers.map((item) => {
            const path = item.playerConfig?.executablePath || "";
            const isSelected = Boolean(
              hasValidPlayer &&
                activeOptionKey === item.key &&
                normalizePlayerExecutablePath(playerConfig?.executablePath).toLowerCase() ===
                  normalizePlayerExecutablePath(path).toLowerCase(),
            );
            const activePath = isSelected ? playerConfig?.executablePath || path : path;
            const tagId = `welcome-player-${toSafeDomId(item.key)}-tag`;

            return (
              <div
                key={item.key}
                className={styles.choiceRow}
                data-selected={isSelected ? "true" : "false"}
              >
                <div className={styles.choiceRowMain}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={item.label}
                    aria-describedby={tagId}
                    data-auto-select-on-arrow="true"
                    className={styles.choiceRadioBtn}
                    disabled={isResolvingPlayer || isSaving}
                    onKeyDown={handleRadioKeyDown}
                    onClick={() => onSelectInstalledOtherPlayer?.(item)}
                  >
                    <span className={styles.radioDot} aria-hidden="true" />
                    <span className={styles.choiceCopy}>
                      <span className={styles.choiceTitle}>{item.label}</span>
                      <span id={tagId} className={styles.choiceTag}>{t("welcome.players.installedOtherTag")}</span>
                    </span>
                  </button>

                  <div className={styles.choiceRight}>
                    <span className={styles.detectedPill}>
                      <CheckIcon size={13} />
                      <span>{t("welcome.players.detected")}</span>
                    </span>
                  </div>
                </div>

                {isSelected && activePath && (
                  <div className={styles.choiceDetails}>
                    <p className={styles.choicePath}>{cleanDisplayPath(activePath)}</p>
                  </div>
                )}
              </div>
            );
          })}

          <div
            className={styles.choiceRow}
            data-selected={isOtherPlayerSelected ? "true" : "false"}
          >
            <div className={styles.choiceRowMain}>
              <button
                type="button"
                role="radio"
                aria-checked={isOtherPlayerSelected}
                aria-label={t("welcome.players.otherName")}
                aria-describedby="welcome-player-other-tag"
                data-auto-select-on-arrow="false"
                className={styles.choiceRadioBtn}
                disabled={isResolvingPlayer || isSaving}
                onKeyDown={handleRadioKeyDown}
                onClick={onSelectOtherPlayerCard}
              >
                <span className={styles.radioDot} aria-hidden="true" />
                <span className={styles.choiceCopy}>
                  <span className={styles.choiceTitle}>{t("welcome.players.otherName")}</span>
                  <span id="welcome-player-other-tag" className={styles.choiceTag}>{t("welcome.players.otherTag")}</span>
                </span>
              </button>

              <div className={styles.choiceRight}>
                {activeOtherName && (
                  <span className={styles.choicePlayerName}>{activeOtherName}</span>
                )}
                <button
                  type="button"
                  className={styles.linkBtn}
                  disabled={isResolvingPlayer || isSaving}
                  onClick={() => void onPickManualExecutable("other")}
                >
                  {isOtherPlayerSelected
                    ? t("welcome.players.otherChangeBtn")
                    : t("welcome.players.otherPickBtn")}
                </button>
              </div>
            </div>

            {isOtherPlayerSelected && playerConfig?.executablePath && (
              <div className={styles.choiceDetails}>
                <p className={styles.choicePath}>
                  {cleanDisplayPath(playerConfig.executablePath)}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {!hasValidPlayer && !isResolvingPlayer && (
        <p className={styles.mutedHint}>{t("welcome.players.noneFound")}</p>
      )}

      <OnboardingHelp
        title={t("welcome.faq.step3.title")}
        items={t("welcome.faq.step3.items", { returnObjects: true })}
      />
    </div>
  );
}
