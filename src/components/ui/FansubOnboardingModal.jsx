import { useState, useEffect, useCallback, useRef } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useStore } from "../../hooks/useStore";
import { useFansubProbe } from "../../hooks/useFansubProbe";
import {
  getPreferredResolution,
  buildPersistedFansubConfig,
  buildCustomFansubMeta,
  getRecommendedTorrentPreset,
} from "../../utils/torrentConfig";
import { PRESET_FANSUBS, SUPPORTED_RESOLUTIONS } from "../../constants";
import Modal from "./Modal";
import { FansubProbeChoice } from "./FansubProbeChoice";
import { CheckIcon, CloseIcon, PlayCircleIcon, StarIcon } from "../icons";
import styles from "./FansubOnboardingModal.module.css";

function FansubOnboardingModal({ onComplete, settings, onApply, onCancel }) {
  const { t } = useTranslation();
  const { data, setSettings } = useStore();
  const initialSettings = useRef(settings || data?.settings).current;
  const savingRef = useRef(false);
  const mounted = useRef(true);
  const customInputRef = useRef(null);
  const { probe, runProbe, reset: resetProbe } = useFansubProbe();
  const [error, setError] = useState("");

  const [selected, setSelected] = useState([]);
  const [customFansubs, setCustomFansubs] = useState([]);
  const [customInput, setCustomInput] = useState("");
  const [principal, setPrincipal] = useState(null);
  const [resolution, setResolution] = useState("1080p");
  const [presetLanguage, setPresetLanguage] = useState(null);
  const [saving, setSaving] = useState(false);
  // Metadata por fansub: { [name]: { language, nyaaCategory, useResolutionFilter } }
  const [fansubMeta, setFansubMeta] = useState({});
  const isProbing = probe.status === "probing";

  useEffect(() => {
    const existing = initialSettings?.torrent?.fansubs || [];
    if (existing.length > 0) {
      const names = existing.map((f) => f.name);
      setSelected(names);
      const principalEntry = existing.find((f) => f.principal);
      if (principalEntry) setPrincipal(principalEntry.name);

      setResolution(getPreferredResolution(initialSettings));

      const customs = names.filter((n) => !PRESET_FANSUBS.some((p) => p.toLowerCase() === n.toLowerCase()));
      setCustomFansubs(customs);

      const meta = {};
      existing.forEach((f) => {
        meta[f.name] = {
          language: f.language || "en",
          nyaaCategory: f.nyaaCategory || "1_2",
          useResolutionFilter: f.nyaaCategory === "1_3" ? false : typeof f.useResolutionFilter === "boolean" ? f.useResolutionFilter : true,
        };
      });
      setFansubMeta(meta);
    } else {
      setResolution(getPreferredResolution(initialSettings));
    }
  }, [initialSettings]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const allOptions = [
    ...PRESET_FANSUBS,
    ...customFansubs.filter((c) => !PRESET_FANSUBS.some((p) => p.toLowerCase() === c.toLowerCase())),
  ];

  const applyQuickPreset = (lang) => {
    const preset = getRecommendedTorrentPreset(lang, resolution);
    setSelected(preset.fansubNames);
    setPrincipal(preset.principal);
    setResolution(preset.resolution);
    setPresetLanguage(lang);
    setError("");
  };

  const toggleFansub = (name) => {
    setSelected((prev) => {
      if (prev.some((s) => s.toLowerCase() === name.toLowerCase())) {
        const next = prev.filter((s) => s.toLowerCase() !== name.toLowerCase());
        if (principal?.toLowerCase() === name.toLowerCase()) setPrincipal(null);
        return next;
      }
      return [...prev, name];
    });
  };

  const focusCustomInput = useCallback(() => {
    if (customInputRef.current?.isConnected && !customInputRef.current.disabled) {
      customInputRef.current.focus();
      return;
    }
    requestAnimationFrame(() => {
      if (customInputRef.current?.isConnected && !customInputRef.current.disabled) {
        customInputRef.current.focus();
      }
    });
  }, []);

  const addCustomWithCategory = useCallback(
    (name, category) => {
      setCustomFansubs((prev) => (prev.some((c) => c.toLowerCase() === name.toLowerCase()) ? prev : [...prev, name]));
      setSelected((prev) => (prev.some((s) => s.toLowerCase() === name.toLowerCase()) ? prev : [...prev, name]));
      setFansubMeta((prev) => ({
        ...prev,
        [name]: buildCustomFansubMeta(category),
      }));
      setCustomInput("");
      resetProbe();
      focusCustomInput();
    },
    [resetProbe, focusCustomInput],
  );

  const handleCancelProbe = useCallback(() => {
    resetProbe();
    focusCustomInput();
  }, [resetProbe, focusCustomInput]);

  const probeAndAdd = async (rawName) => {
    const name = (rawName || "").trim();
    if (!name || isProbing) return;
    const isDuplicate = allOptions.some((o) => o.toLowerCase() === name.toLowerCase());
    if (isDuplicate) {
      setCustomInput("");
      return;
    }
    const category = await runProbe(name);
    if (category) {
      addCustomWithCategory(name, category);
    }
  };

  const handleAddCustom = () => {
    void probeAndAdd(customInput);
  };

  const handleRetryProbe = () => {
    void probeAndAdd(probe.name);
  };

  const handleRemoveCustom = (name) => {
    setCustomFansubs((prev) => prev.filter((c) => c !== name));
    setSelected((prev) => prev.filter((s) => s.toLowerCase() !== name.toLowerCase()));
    setFansubMeta((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
    if (principal?.toLowerCase() === name.toLowerCase()) setPrincipal(null);
  };

  const updateFansubMeta = (name, field, value) => {
    setFansubMeta((prev) => ({
      ...prev,
      [name]: {
        ...(prev[name] || { language: "en", nyaaCategory: "1_2", useResolutionFilter: true }),
        [field]: value,
        ...(field === "nyaaCategory"
          ? value === "1_3"
            ? { useResolutionFilter: false }
            : { useResolutionFilter: true }
          : {}),
      },
    }));
  };

  const handleSave = useCallback(async () => {
    if (selected.length === 0 || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const torrent = {
        resolution,
        ...(presetLanguage ? { language: presetLanguage } : {}),
        fansubs: selected.map((name) => {
          const meta = fansubMeta[name] || {};
          return buildPersistedFansubConfig(name, {
            ...meta,
            principal: principal ? name.toLowerCase() === principal.toLowerCase() : false,
          });
        }),
      };
      if (onApply) {
        onApply(torrent);
        return;
      }
      await setSettings((latest) => ({
        ...latest,
        torrent: { ...latest.torrent, ...torrent },
      }));
      onComplete?.();
    } catch (e) {
      console.error("[FansubOnboarding] Error guardando:", e);
      if (mounted.current) setError(t("pages.modals.fansubOnboarding.saveError"));
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [selected, principal, resolution, presetLanguage, fansubMeta, setSettings, onComplete, onApply, t]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddCustom();
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={() => {
        if (!saving && onCancel) onCancel();
      }}
      hideClose={!onCancel || saving}
      closeOnBackdrop={Boolean(onCancel) && !saving}
      size="md"
      title={onApply ? t("pages.modals.fansubOnboarding.titleEdit") : t("pages.modals.fansubOnboarding.titleSetup")}
      footer={
        <div className={styles.footerBar}>
          <div className={styles.footerMessages}>
            {error && <p className={styles.warningText} role="alert">{error}</p>}
            {selected.length > 0 && !principal && (
              <p className={styles.warningText}>{t("pages.modals.fansubOnboarding.noPrincipalWarn")}</p>
            )}
          </div>
          <div className={styles.footerActions}>
            {onCancel && (
              <button type="button" className={styles.cancelBtn} onClick={onCancel} disabled={saving}>
                {t("pages.modals.fansubOnboarding.cancel")}
              </button>
            )}
            <button type="button" className={styles.saveBtn} onClick={handleSave} disabled={selected.length === 0 || saving}>
              {saving
                ? t("pages.modals.fansubOnboarding.saving")
                : onApply
                  ? t("pages.modals.fansubOnboarding.applyDraft")
                  : t("pages.modals.fansubOnboarding.saveContinue")}
            </button>
          </div>
        </div>
      }
    >
      <div className={styles.container}>
        <div className={styles.presetRow}>
          <span className={styles.presetLabel}>{t("pages.modals.fansubOnboarding.quickPresets")}</span>
          <div className={styles.presetBtns}>
            <button type="button" className={styles.presetBtn} onClick={() => applyQuickPreset("es")}>
              {t("pages.modals.fansubOnboarding.presetEs")}
            </button>
            <button type="button" className={styles.presetBtn} onClick={() => applyQuickPreset("en")}>
              {t("pages.modals.fansubOnboarding.presetEn")}
            </button>
          </div>
        </div>

        <div className={styles.section}>
          <span className={styles.sectionLabel}>{t("pages.modals.fansubOnboarding.selectGroups")}</span>
          <div className={styles.fansubGrid}>
            {allOptions.map((name) => {
              const isSelected = selected.some((s) => s.toLowerCase() === name.toLowerCase());
              const isCustom = customFansubs.some((c) => c.toLowerCase() === name.toLowerCase());
              const meta = fansubMeta[name] || {};
              const category = meta.nyaaCategory || "1_2";
              const useResolutionFilter = category === "1_3" ? false : meta.useResolutionFilter !== false;
              return (
                <div key={name} className={styles.chipBlock}>
                  <div className={styles.fansubChip} data-selected={isSelected ? "true" : "false"}>
                    <button
                      type="button"
                      className={styles.fansubChipMain}
                      onClick={() => toggleFansub(name)}
                      aria-pressed={isSelected}
                    >
                      <span className={styles.chipCheck}>{isSelected ? <CheckIcon size={12} /> : null}</span>
                      <span>{name}</span>
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        className={styles.chipRemove}
                        onClick={() => handleRemoveCustom(name)}
                        aria-label={t("pages.modals.fansubOnboarding.removeAria", { name })}
                      >
                        <CloseIcon size={12} />
                      </button>
                    )}
                  </div>
                  {isCustom && isSelected && (
                    <div className={styles.customMeta}>
                      <div className={styles.metaRow}>
                        <span className={styles.metaLabel}>{t("pages.modals.fansubOnboarding.nyaaCategoryLabel")}</span>
                        <span className={styles.metaValue}>
                          {category === "1_3"
                            ? t("pages.modals.fansubProbe.spanish")
                            : t("pages.modals.fansubProbe.english")}
                        </span>
                      </div>
                      {category === "1_2" && (
                        <div className={styles.metaRow}>
                          <span className={styles.metaLabel}>{t("pages.modals.fansubOnboarding.resolutionLabel")}</span>
                          <button
                            type="button"
                            className={styles.metaToggle}
                            data-active={useResolutionFilter ? "true" : "false"}
                            onClick={() => updateFansubMeta(name, "useResolutionFilter", true)}
                          >
                            {t("pages.modals.fansubOnboarding.filter")}
                          </button>
                          <button
                            type="button"
                            className={styles.metaToggle}
                            data-active={!useResolutionFilter ? "true" : "false"}
                            onClick={() => updateFansubMeta(name, "useResolutionFilter", false)}
                          >
                            {t("pages.modals.fansubOnboarding.noFilter")}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className={styles.addCustomRow}>
            <input
              ref={customInputRef}
              type="text"
              className={styles.customInput}
              placeholder={t("pages.modals.fansubOnboarding.customPlaceholder")}
              value={customInput}
              disabled={isProbing}
              onChange={(e) => {
                setCustomInput(e.target.value);
                if (probe.status !== "idle" && !isProbing) resetProbe();
              }}
              onKeyDown={handleKeyDown}
            />
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleAddCustom}
              disabled={!customInput.trim() || isProbing}
            >
              {isProbing ? t("pages.modals.fansubProbe.searchingBtn") : t("pages.modals.fansubOnboarding.addBtn")}
            </button>
          </div>
          <FansubProbeChoice
            probe={probe}
            onPick={(category) => addCustomWithCategory(probe.name, category)}
            onCancel={handleCancelProbe}
            onRetry={handleRetryProbe}
          />
        </div>

        {selected.length > 0 && (
          <div className={styles.principalSection}>
            <div className={styles.principalHeader}>
              <StarIcon size={15} className={styles.headerIcon} />
              <span className={styles.principalLabel}>{t("pages.modals.fansubOnboarding.principalTitle")}</span>
            </div>
            <div className={styles.principalGrid}>
              {selected.map((name) => (
                <label
                  key={name}
                  className={styles.radioItem}
                  data-active={principal === name ? "true" : "false"}
                >
                  <input
                    type="radio"
                    name="principal-fansub"
                    checked={principal === name}
                    onChange={() => setPrincipal(name)}
                    className={styles.radioInput}
                  />
                  <span className={styles.radioLabel}>{name}</span>
                </label>
              ))}
            </div>
            <p className={styles.principalHint}>
              {t("pages.modals.fansubOnboarding.principalHint")}
            </p>
          </div>
        )}

        <div className={styles.section}>
          <div className={styles.principalHeader}>
            <PlayCircleIcon size={15} className={styles.headerIcon} />
            <span className={styles.sectionLabel}>{t("pages.modals.fansubOnboarding.resolutionTitle")}</span>
          </div>
          <div className={styles.resolutionGrid}>
            {(SUPPORTED_RESOLUTIONS.includes(resolution)
              ? SUPPORTED_RESOLUTIONS
              : [resolution, ...SUPPORTED_RESOLUTIONS]
            ).map((res) => (
              <label
                key={res || "none"}
                className={styles.radioItem}
                data-active={resolution === res ? "true" : "false"}
              >
                <input
                  type="radio"
                  name="resolution-select"
                  checked={resolution === res}
                  onChange={() => setResolution(res)}
                  className={styles.radioInput}
                />
                <span className={styles.radioLabel}>
                  {res || t("config.torrents.resolutionNone")}
                </span>
              </label>
            ))}
          </div>
          <p className={styles.principalHint}>
            {resolution === "" ? (
              t("config.torrents.resolutionNoneHint")
            ) : (
              <Trans i18nKey="pages.modals.fansubOnboarding.resolutionHint" components={{ strong: <strong /> }} />
            )}
          </p>
        </div>
      </div>
    </Modal>
  );
}

export default FansubOnboardingModal;
