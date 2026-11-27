import { useState, useEffect, useRef, useMemo } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useStore } from "../../hooks/useStore";
import {
  buildPersistedFansubConfig,
  getAllFansubs,
  getFansubDetail,
  getPrincipalFansub,
} from "../../utils/torrentConfig";
import { SettingsIcon, ChevronDownIcon, AlertCircleIcon, CheckIcon } from "../icons";
import Modal from "./Modal";
import styles from "./TorrentAliasModal.module.css";

function buildInitialMeta(name, settings) {
  if (!name) {
    return {
      language: "en",
      nyaaCategory: "1_2",
      useResolutionFilter: true,
    };
  }

  const existing = getAllFansubs(settings).find(
    (fansub) => fansub.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    return {
      language: existing.language || "en",
      nyaaCategory: existing.nyaaCategory || "1_2",
      useResolutionFilter: existing.nyaaCategory === "1_3" ? false : Boolean(existing.useResolutionFilter),
    };
  }

  const detail = getFansubDetail(name);
  return {
    language: detail.defaultLang,
    nyaaCategory: detail.nyaaCategory,
    useResolutionFilter: detail.nyaaCategory === "1_3" ? false : Boolean(detail.useResolutionFilter),
  };
}

function TorrentAliasModal({
  isOpen,
  onClose,
  initialValue,
  initialFansub,
  animeTitle,
  onSave,
  onError = null,
  feedback = null,
}) {
  const { t } = useTranslation();
  const { data, setSettings } = useStore();
  const inputRef = useRef(null);
  const principalFansub = useMemo(() => getPrincipalFansub(data.settings), [data.settings]);
  const configuredFansubs = useMemo(() => {
    const fansubs = getAllFansubs(data.settings);
    if (initialFansub && !fansubs.some((fansub) => fansub.name.toLowerCase() === initialFansub.toLowerCase())) {
      return [...fansubs, buildPersistedFansubConfig(initialFansub)];
    }
    return fansubs;
  }, [data.settings, initialFansub]);

  const [alias, setAlias] = useState(initialValue || "");
  const [selectedFansub, setSelectedFansub] = useState(initialFansub || "__principal__");
  const [customFansubName, setCustomFansubName] = useState("");
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [customMeta, setCustomMeta] = useState({ language: "en", nyaaCategory: "1_2", useResolutionFilter: true });
  const [saving, setSaving] = useState(false);
  const [localFeedback, setLocalFeedback] = useState(null);
  const savingRef = useRef(false);

  const effectiveFansubName = selectedFansub === "__principal__" ? principalFansub : selectedFansub;
  const currentFansubName = customFansubName.trim() || effectiveFansubName;
  const prevFansubRef = useRef(initialFansub || principalFansub);

  useEffect(() => {
    if (!isOpen) {
      savingRef.current = false;
      setSaving(false);
      return;
    }

    setAlias(initialValue || "");
    const initialSelected = initialFansub || "__principal__";
    setSelectedFansub(initialSelected);
    setCustomFansubName("");
    setIsAdvancedOpen(false);
    setLocalFeedback(null);

    const initialMetaName = initialSelected !== "__principal__" ? initialSelected : null;
    setCustomMeta(buildInitialMeta(initialMetaName, data.settings));

    prevFansubRef.current = initialFansub || principalFansub;
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, [isOpen, initialValue, initialFansub, principalFansub, data.settings]);

  useEffect(() => {
    if (!isOpen || !currentFansubName || !prevFansubRef.current) return;
    
    if (currentFansubName !== prevFansubRef.current) {
      setAlias((currentAlias) => {
        if (!currentAlias) {
          if (animeTitle) return `[${currentFansubName}] ${animeTitle}`;
          return `[${currentFansubName}] `;
        }
        
        const bracketRegex = /^\[(.*?)\]/;
        const hasBracket = bracketRegex.test(currentAlias);
        
        if (hasBracket) {
          return currentAlias.replace(bracketRegex, `[${currentFansubName}]`);
        }
        
        return `[${currentFansubName}] ${currentAlias}`;
      });
      prevFansubRef.current = currentFansubName;
    }
  }, [currentFansubName, isOpen, animeTitle]);

  const handleFansubSelect = (event) => {
    const nextSelected = event.target.value;
    setSelectedFansub(nextSelected);
    setLocalFeedback(null);
    if (!customFansubName.trim() && nextSelected !== "__principal__") {
      setCustomMeta(buildInitialMeta(nextSelected, data.settings));
    }
  };

  const handleCustomFansubChange = (event) => {
    const nextName = event.target.value;
    setCustomFansubName(nextName);
    setLocalFeedback(null);
    if (nextName.trim()) {
      setCustomMeta(buildInitialMeta(nextName.trim(), data.settings));
    } else if (selectedFansub !== "__principal__") {
      setCustomMeta(buildInitialMeta(selectedFansub, data.settings));
    }
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setLocalFeedback(null);

    try {
      let finalFansub = selectedFansub === "__principal__" ? null : selectedFansub;
      const trimmedCustomName = customFansubName.trim();
      const existingFansubs = getAllFansubs(data.settings);

      if (trimmedCustomName) {
        finalFansub = trimmedCustomName;
        const duplicate = existingFansubs.find(
          (fansub) => fansub.name.toLowerCase() === trimmedCustomName.toLowerCase(),
        );

        const updatedFansubConfig = buildPersistedFansubConfig(duplicate?.name || trimmedCustomName, customMeta);
        const nextFansubs = duplicate
          ? existingFansubs.map((f) =>
              f.name.toLowerCase() === trimmedCustomName.toLowerCase() ? updatedFansubConfig : f,
            )
          : [...existingFansubs, updatedFansubConfig];

        await setSettings({
          ...data.settings,
          torrent: {
            ...(data.settings?.torrent || {}),
            fansubs: nextFansubs,
          },
        });
      } else if (selectedFansub && selectedFansub !== "__principal__") {
        const existing = existingFansubs.find(
          (f) => f.name.toLowerCase() === selectedFansub.toLowerCase(),
        );
        const updatedConfig = buildPersistedFansubConfig(existing?.name || selectedFansub, customMeta);
        const nextFansubs = existing
          ? existingFansubs.map((f) =>
              f.name.toLowerCase() === selectedFansub.toLowerCase() ? updatedConfig : f,
            )
          : [...existingFansubs, updatedConfig];

        await setSettings({
          ...data.settings,
          torrent: {
            ...(data.settings?.torrent || {}),
            fansubs: nextFansubs,
          },
        });
      }

      const result = await onSave({
        alias: alias.trim(),
        torrentSourceFansub: finalFansub,
      });

      if (result && result.status === "empty") {
        setLocalFeedback({
          type: "empty",
          message:
            result.message ||
            t("pages.modals.torrentAlias.emptyMsg", { fansub: finalFansub || currentFansubName }),
          onForceSave: () => {
            onClose();
          },
        });
        return;
      }

      if (result && result.status === "error") {
        setLocalFeedback({
          type: "error",
          message:
            result.message ||
            t("pages.modals.torrentAlias.errorMsg", { fansub: finalFansub || currentFansubName }),
          onRetry: handleSave,
        });
        return;
      }

      onClose();
    } catch (error) {
      console.error("[TorrentAliasModal] Error guardando configuración:", error);
      onError?.(t("pages.modals.torrentAlias.saveError"));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      handleSave();
    }
  };

  const activeFansubToConfigure = customFansubName.trim() || (selectedFansub !== "__principal__" ? selectedFansub : null);

  const renderFeedbackBanner = () => {
    if (saving) {
      return (
        <div className={`${styles.banner} ${styles.bannerLoading}`} role="status">
          <div className={styles.bannerContent}>
            <div className={styles.spinner} />
            <span className={styles.bannerText}>
              {t("pages.modals.torrentAlias.querying", { fansub: currentFansubName })}
            </span>
          </div>
        </div>
      );
    }

    const currentFeedback = feedback || localFeedback;
    if (!currentFeedback) return null;

    const { type, message, onRetry, onForceSave } = currentFeedback;
    if (!type || !message) return null;

    const bannerClassMap = {
      loading: styles.bannerLoading,
      success: styles.bannerSuccess,
      empty: styles.bannerEmpty,
      error: styles.bannerError,
    };

    return (
      <div className={`${styles.banner} ${bannerClassMap[type] || ""}`} role="status">
        <div className={styles.bannerContent}>
          <span className={styles.bannerIcon}>
            {type === "loading" && <div className={styles.spinner} />}
            {type === "success" && <CheckIcon size={14} />}
            {type === "empty" && <AlertCircleIcon size={14} />}
            {type === "error" && <AlertCircleIcon size={14} />}
          </span>
          <span className={styles.bannerText}>{message}</span>
        </div>
        {type === "error" && onRetry && (
          <button type="button" className={styles.retryBtn} onClick={onRetry}>
            {t("pages.modals.torrentAlias.retry")}
          </button>
        )}
        {type === "empty" && onForceSave && (
          <button type="button" className={styles.forceSaveBtn} onClick={onForceSave}>
            {t("pages.modals.torrentAlias.forceSave")}
          </button>
        )}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { if (!savingRef.current && !saving) onClose(); }}
      hideClose={saving}
      closeOnBackdrop={!saving}
      size="md"
      title={t("pages.modals.torrentAlias.title")}
      footer={
        <>
          <button
            type="button"
            className={`${styles.btn} ${styles.cancelBtn}`}
            disabled={saving}
            onClick={() => { if (!savingRef.current && !saving) onClose(); }}
          >
            {t("pages.modals.torrentAlias.cancel")}
          </button>
          <button type="button" className={`${styles.btn} ${styles.saveBtn}`} onClick={handleSave} disabled={saving}>
            {saving ? t("pages.modals.torrentAlias.applying") : t("pages.modals.torrentAlias.apply")}
          </button>
        </>
      }
    >
      <div className={styles.container}>
        {renderFeedbackBanner()}

        <fieldset className={styles.fieldset} disabled={saving}>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="fansub-source-select">{t("pages.modals.torrentAlias.feedSource")}</label>
          <select
            id="fansub-source-select"
            className={styles.select}
            value={selectedFansub}
            onChange={handleFansubSelect}
          >
            <option value="__principal__">
              {t("pages.modals.torrentAlias.usePrincipal", { suffix: principalFansub ? ` (${principalFansub})` : "" })}
            </option>
            {configuredFansubs
              .filter((f) => !principalFansub || f.name.toLowerCase() !== principalFansub.toLowerCase())
              .map((fansub) => (
              <option key={fansub.name} value={fansub.name}>
                {fansub.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="fansub-new-name">{t("pages.modals.torrentAlias.addNewFansub")}</label>
          <input
            id="fansub-new-name"
            type="text"
            className={styles.input}
            value={customFansubName}
            onChange={handleCustomFansubChange}
            placeholder={t("pages.modals.torrentAlias.newFansubPlaceholder")}
          />
          <p className={styles.hint}>{t("pages.modals.torrentAlias.newFansubHint")}</p>
        </div>

        <div className={styles.accordion}>
          <button
            type="button"
            className={styles.accordionTrigger}
            onClick={() => setIsAdvancedOpen((prev) => !prev)}
            aria-expanded={isAdvancedOpen || Boolean(customFansubName.trim())}
            aria-controls="advanced-feed-options"
          >
            <span className={styles.accordionTitleWrap}>
              <SettingsIcon size={12} />
              <span>{t("pages.modals.torrentAlias.advancedOptions", { suffix: activeFansubToConfigure ? ` (${activeFansubToConfigure})` : "" })}</span>
            </span>
            <span
              className={[
                styles.accordionChevron,
                (isAdvancedOpen || Boolean(customFansubName.trim())) && styles.accordionChevronOpen,
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <ChevronDownIcon size={12} />
            </span>
          </button>

          {(isAdvancedOpen || Boolean(customFansubName.trim())) && (
            <div id="advanced-feed-options" className={styles.accordionBody}>
              <div className={styles.metaBox}>
                <span className={styles.metaTitle}>{t("pages.modals.torrentAlias.categoryAndLang")}</span>
                <div className={styles.metaRow}>
                  <button
                    className={`${styles.metaToggle} ${customMeta.language === "en" ? styles.metaToggleActive : ""}`}
                    onClick={() => setCustomMeta({ language: "en", nyaaCategory: "1_2", useResolutionFilter: true })}
                    type="button"
                  >
                    {t("pages.modals.torrentAlias.english")}
                  </button>
                  <button
                    className={`${styles.metaToggle} ${customMeta.language === "es" ? styles.metaToggleActive : ""}`}
                    onClick={() => setCustomMeta({ language: "es", nyaaCategory: "1_3", useResolutionFilter: false })}
                    type="button"
                  >
                    {t("pages.modals.torrentAlias.spanish")}
                  </button>
                </div>
                <div className={styles.metaRow}>
                  <button
                    className={`${styles.metaToggle} ${customMeta.nyaaCategory === "1_2" ? styles.metaToggleActive : ""}`}
                    onClick={() => setCustomMeta((prev) => ({ ...prev, nyaaCategory: "1_2", useResolutionFilter: true }))}
                    type="button"
                  >
                    English-Translated
                  </button>
                  <button
                    className={`${styles.metaToggle} ${customMeta.nyaaCategory === "1_3" ? styles.metaToggleActive : ""}`}
                    onClick={() => setCustomMeta((prev) => ({ ...prev, nyaaCategory: "1_3", useResolutionFilter: false }))}
                    type="button"
                  >
                    Non-English
                  </button>
                </div>
                {customMeta.nyaaCategory === "1_2" ? (
                  <>
                    <label className={styles.checkboxRow}>
                      <input
                        type="checkbox"
                        checked={customMeta.useResolutionFilter}
                        onChange={(event) =>
                          setCustomMeta((prev) => ({ ...prev, useResolutionFilter: event.target.checked }))
                        }
                      />
                      {t("pages.modals.torrentAlias.filterByRes")}
                    </label>
                    {!customMeta.useResolutionFilter && (
                      <p className={styles.hint}>
                        {t("pages.modals.torrentAlias.filterByResOffHint")}
                      </p>
                    )}
                  </>
                ) : (
                  <p className={styles.hint}>{t("pages.modals.torrentAlias.nonEnglishHint")}</p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="torrent-alias-input">{t("pages.modals.torrentAlias.manualTitleLabel")}</label>
          <input
            id="torrent-alias-input"
            ref={inputRef}
            type="text"
            className={styles.input}
            value={alias}
            onChange={(event) => setAlias(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("pages.modals.torrentAlias.manualTitlePlaceholder")}
          />
          <p className={styles.hint}>
            <Trans i18nKey="pages.modals.torrentAlias.manualTitleHint" components={{ strong: <strong /> }} />
          </p>
        </div>
        </fieldset>
      </div>
    </Modal>
  );
}

export default TorrentAliasModal;

