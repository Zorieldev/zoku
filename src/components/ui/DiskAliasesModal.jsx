import { normalizeDiskAlias, cleanDiskAlias as cleanCandidateAlias } from "../../utils/diskAliases";
import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { FolderIcon, CloseIcon, PlusIcon, AlertCircleIcon, LinkIcon } from "../icons";
import Modal from "./Modal";
import styles from "./DiskAliasesModal.module.css";

function DiskAliasesModal({
  isOpen,
  onClose,
  animeTitle = "",
  folderName = null,
  diskAliases = [],
  onSave,
  onOpenLinkFolder,
  validateAliases = null,
  identity = "disk-aliases",
}) {
  const { t } = useTranslation();
  const [aliases, setAliases] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [showPendingHint, setShowPendingHint] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletedHistory, setDeletedHistory] = useState(null);
  const inputRef = useRef(null);
  const [editingIndex, setEditingIndex] = useState(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const lockRef = useRef(false);
  const expectedRef = useRef([]);
  const initialAliasesRef = useRef(diskAliases);
  initialAliasesRef.current = diskAliases;
  const generationRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    const initialList = Array.isArray(initialAliasesRef.current)
      ? initialAliasesRef.current.filter(Boolean)
      : initialAliasesRef.current
        ? [String(initialAliasesRef.current).trim()].filter(Boolean)
        : [];
    expectedRef.current = [...initialList];
    setAliases(initialList);
    setEditingIndex(null);
    setSyncFailed(false);
    const generation = ++generationRef.current;
    setInputValue("");
    setShowPendingHint(false);
    setErrorMessage("");
    setDeletedHistory(null);
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    return () => { clearTimeout(timer); if (generationRef.current === generation) generationRef.current += 1; };
  }, [isOpen, identity]);

  const handleAddAlias = () => {
    if (lockRef.current || syncFailed) return;
    const raw = inputValue.trim();
    if (!raw) return;

    // Soporte para agregar o pegar múltiples nombres separados por coma, punto y coma o salto de línea
    const candidates = raw
      .split(/[\n,;]+/)
      .map(cleanCandidateAlias)
      .filter(Boolean);

    if (candidates.length === 0) return;

    const tooShort = candidates.find((c) => c.length < 2);
    if (tooShort && candidates.length === 1) {
      setErrorMessage(t("pages.modals.diskAliases.tooShortError"));
      return;
    }

    const newAliases = aliases.filter((_, index) => index !== editingIndex);
    let hadDuplicates = false;

    candidates.forEach((candidate) => {
      if (candidate.length < 2) return;
      const exists = newAliases.some(
        (a) => normalizeDiskAlias(a) === normalizeDiskAlias(candidate),
      );
      if (exists) {
        hadDuplicates = true;
      } else {
        if (editingIndex !== null && candidates.length === 1) newAliases.splice(editingIndex, 0, candidate);
        else newAliases.push(candidate);
      }
    });

    if (hadDuplicates && (editingIndex !== null || candidates.length === 1 && newAliases.length === aliases.length)) {
      setErrorMessage(t("pages.modals.diskAliases.duplicateName"));
      return;
    }

    try { validateAliases?.(newAliases); }
    catch (error) { setErrorMessage(error.message); return; }
    setEditingIndex(null);
    setErrorMessage("");
    setDeletedHistory(null);
    setAliases(newAliases);
    setInputValue("");
    setShowPendingHint(false);
    inputRef.current?.focus();
  };

  const handleRemoveAlias = (aliasToRemove) => {
    if (lockRef.current || syncFailed) return;
    setErrorMessage("");
    setEditingIndex(null);
    const index = aliases.indexOf(aliasToRemove);
    setDeletedHistory({ item: aliasToRemove, index });
    setAliases((prev) => prev.filter((a) => a !== aliasToRemove));
  };

  const handleClearAll = () => {
    if (lockRef.current || syncFailed) return;
    setErrorMessage("");
    setEditingIndex(null);
    setInputValue("");
    setShowPendingHint(false);
    setDeletedHistory({ items: [...aliases] });
    setAliases([]);
    inputRef.current?.focus();
  };

  const handleUndo = () => {
    if (lockRef.current || syncFailed) return;
    if (!deletedHistory) return;
    if (deletedHistory.items) {
      setAliases(deletedHistory.items);
    } else if (deletedHistory.item) {
      setAliases((prev) => {
        if (prev.includes(deletedHistory.item)) return prev;
        const next = [...prev];
        const insertIdx = Math.min(deletedHistory.index ?? next.length, next.length);
        next.splice(insertIdx, 0, deletedHistory.item);
        return next;
      });
    }
    setDeletedHistory(null);
    setErrorMessage("");
  };

  const handleEditAlias = (aliasToEdit) => {
    if (lockRef.current || syncFailed) return;
    setInputValue(aliasToEdit);
    setEditingIndex(aliases.indexOf(aliasToEdit));
    setErrorMessage("");
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter") {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        handleSave();
      } else {
        event.preventDefault();
        handleAddAlias();
      }
    } else if (event.key === "Backspace" && !inputValue && aliases.length > 0) {
      event.preventDefault();
      handleRemoveAlias(aliases[aliases.length - 1]);
    }
  };

  const handleSave = async () => {
    if (lockRef.current) return;
    if (inputValue.trim()) {
      setErrorMessage('');
      setShowPendingHint(true);
      inputRef.current?.focus();
      return;
    }
    lockRef.current = true;
    setSaving(true);
    const generation = generationRef.current;
    try {
      const result = await onSave?.(aliases, { expectedAliases: expectedRef.current, retryOnly: syncFailed });
      if (generationRef.current !== generation) return;
      if (result?.status === 'superseded') return;
      if (result?.status === 'sync_failed') {
        setSyncFailed(true);
        expectedRef.current = [...aliases];
        setErrorMessage(result.message || t("pages.modals.diskAliases.syncUnknownFallback"));
        return;
      }
      onClose();
    } catch (error) {
      if (generationRef.current === generation) setErrorMessage(error.message || t("pages.modals.diskAliases.saveErrorFallback"));
    } finally {
      lockRef.current = false;
      if (generationRef.current === generation) setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { if (!lockRef.current) onClose(); }}
      hideClose={saving}
      closeOnBackdrop={false}
      size="md"
      title={t("pages.modals.diskAliases.title")}
      footer={
        <div className={styles.footer}>
          <button
            type="button"
            className={`${styles.btn} ${styles.cancelBtn}`}
            disabled={saving}
            onClick={() => { if (!lockRef.current) onClose(); }}
          >
            {t("pages.modals.diskAliases.cancel")}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.saveBtn}`}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? t("pages.modals.diskAliases.saving") : syncFailed ? t("pages.modals.diskAliases.retryScan") : t("pages.modals.diskAliases.save")}
          </button>
        </div>
      }
    >
      <fieldset className={styles.container} disabled={saving || syncFailed}>
        <section className={styles.section} aria-labelledby="folder-section-title">
          <span id="folder-section-title" className={styles.sectionKicker}>
            {t("pages.modals.diskAliases.location")}
          </span>
          <div className={styles.folderCard}>
            {folderName ? (
              <div className={styles.folderLinked}>
                <div className={styles.folderInfo}>
                  <span className={styles.folderIconWrap}>
                    <FolderIcon size={16} />
                  </span>
                  <div className={styles.folderTextGroup}>
                    <span
                      className={styles.folderBadge}
                      aria-label={t("pages.modals.diskAliases.linkedFolderAria", { folder: folderName })}
                    >
                      {folderName}
                    </span>
                  </div>
                </div>
                {onOpenLinkFolder && (
                  <button
                    type="button"
                    className={styles.changeBtn}
                    onClick={onOpenLinkFolder}
                    aria-label={t("pages.modals.diskAliases.changeLinkAria")}
                  >
                    {t("pages.modals.diskAliases.change")}
                  </button>
                )}
              </div>
            ) : (
              <div className={styles.folderEmpty}>
                <div className={styles.folderEmptyInfo}>
                  <span className={styles.folderIconMuted}>
                    <FolderIcon size={16} />
                  </span>
                  <span className={styles.folderEmptyText}>
                    {t("pages.modals.diskAliases.noLinkedFolder")}
                  </span>
                </div>
                {onOpenLinkFolder && (
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={onOpenLinkFolder}
                    aria-label={t("pages.modals.diskAliases.linkOnDiskAria")}
                  >
                    <LinkIcon size={12} />
                    <span>{t("pages.modals.diskAliases.link")}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="aliases-section-title">
          <div className={styles.sectionHeader}>
            <span id="aliases-section-title" className={styles.sectionKicker}>
              {t("pages.modals.diskAliases.recognizedNames", { count: aliases.length })}
            </span>
            {aliases.length > 1 && (
              <button
                type="button"
                className={styles.clearAllBtn}
                onClick={handleClearAll}
                aria-label={t("pages.modals.diskAliases.clearAllAria")}
              >
                {t("pages.modals.diskAliases.clearAll")}
              </button>
            )}
          </div>

          {deletedHistory && (
            <div className={styles.undoBar} role="status">
              <span>
                {deletedHistory.items
                  ? t("pages.modals.diskAliases.deletedMany", { count: deletedHistory.items.length })
                  : t("pages.modals.diskAliases.deletedOne", { item: deletedHistory.item })}
              </span>
              <button
                type="button"
                className={styles.undoBtn}
                onClick={handleUndo}
                aria-label={t("pages.modals.diskAliases.undoAria")}
              >
                {t("pages.modals.diskAliases.undo")}
              </button>
            </div>
          )}

          {aliases.length > 0 ? (
            <div className={styles.chipGrid} role="list" aria-label={t("pages.modals.diskAliases.listAria")}>
              {aliases.map((alias) => (
                <div key={alias} className={styles.chip} role="listitem">
                  <span
                    className={styles.chipText}
                    onClick={() => handleEditAlias(alias)}
                    role="button"
                    tabIndex={saving || syncFailed ? -1 : 0}
                    aria-disabled={saving || syncFailed}
                    aria-label={t("pages.modals.diskAliases.editAria", { alias })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleEditAlias(alias);
                      }
                    }}
                  >
                    {alias}
                  </span>
                  <button
                    type="button"
                    className={styles.chipRemoveBtn}
                    onClick={() => handleRemoveAlias(alias)}
                    aria-label={t("pages.modals.diskAliases.removeAria", { alias })}
                  >
                    <CloseIcon size={11} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.emptyCard} role="status">
              <span className={styles.emptyTitle}>{t("pages.modals.diskAliases.noAliasTitle")}</span>
              <p className={styles.emptyText}>
                {animeTitle ? t("pages.modals.diskAliases.willUseTitle", { title: animeTitle }) : t("pages.modals.diskAliases.willUseSeriesTitle")}
              </p>
            </div>
          )}
        </section>

        <section className={styles.section} aria-labelledby="add-section-title">
          <label htmlFor="disk-alias-new-input" id="add-section-title" className={styles.sectionKicker}>
            {t("pages.modals.diskAliases.addName")}
          </label>
          {showPendingHint && inputValue.trim() && !errorMessage && (
            <p id="disk-alias-pending" className={styles.pendingHint} role="status">
              {t("pages.modals.diskAliases.pendingHint")}
            </p>
          )}
          <div className={styles.addForm}>
            <input
              id="disk-alias-new-input"
              ref={inputRef}
              type="text"
              className={styles.input}
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (errorMessage) setErrorMessage("");
                if (!e.target.value.trim()) { setEditingIndex(null); setShowPendingHint(false); }
              }}
              onKeyDown={handleKeyDown}
              placeholder={t("pages.modals.diskAliases.inputPlaceholder")}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? "disk-alias-error" : showPendingHint && inputValue.trim() ? "disk-alias-pending" : undefined}
            />
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleAddAlias}
              disabled={!inputValue.trim()}
              aria-label={editingIndex !== null ? t("pages.modals.diskAliases.confirmEditAria") : t("pages.modals.diskAliases.addAliasAria")}
            >
              {editingIndex === null && <PlusIcon size={12} />}
              <span>{editingIndex !== null ? t("pages.modals.diskAliases.change") : t("pages.modals.diskAliases.add")}</span>
            </button>
          </div>

          {errorMessage && (
            <div
              id="disk-alias-error"
              className={styles.errorMessage}
              role="alert"
              aria-live="polite"
            >
              <AlertCircleIcon size={13} />
              <span>{errorMessage}</span>
            </div>
          )}

        </section>
      </fieldset>
    </Modal>
  );
}

export default DiskAliasesModal;
