import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CloseIcon } from '../icons';
import styles from './UnsavedSettingsDialog.module.css';

export default function UnsavedSettingsDialog({ onSave, onDiscard, onCancel, isSaving, error, description }) {
  const { t } = useTranslation();
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const busyRef = useRef(false);
  const actionsRef = useRef({ onCancel, isSaving });
  actionsRef.current = { onCancel, isSaving };

  useEffect(() => {
    if (!isSaving) {
      busyRef.current = false;
    }
  }, [isSaving]);

  useEffect(() => {
    const trigger = document.activeElement;
    cancelRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!actionsRef.current.isSaving && !busyRef.current) actionsRef.current.onCancel();
      }
      if (event.key !== 'Tab') return;
      const buttons = [...dialogRef.current.querySelectorAll('button:not(:disabled)')];
      if (!buttons.length) { event.preventDefault(); dialogRef.current.focus(); return; }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    const handleFocus = (event) => {
      if (!dialogRef.current?.contains(event.target)) {
        (actionsRef.current.isSaving ? dialogRef.current : cancelRef.current)?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocus);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocus);
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    if (isSaving) dialogRef.current?.focus();
  }, [isSaving]);

  const runGuardedAction = (action) => {
    if (isSaving || busyRef.current) return;
    busyRef.current = true;
    Promise.resolve(action?.()).finally(() => {
      busyRef.current = false;
    });
  };

  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- backdrop de dialogo
    <div
      className={styles.overlay}
      data-drag-scroll-ignore
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving && !busyRef.current) {
          onCancel();
        }
      }}
    >
      <div
        className={styles.dialog}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        aria-busy={Boolean(isSaving)}
        tabIndex={-1}
      >
        <div className={styles.header}>
          <h2 id={headingId} className={styles.title}>{t('unsavedDialog.title')}</h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => { if (!isSaving && !busyRef.current) onCancel(); }}
            disabled={isSaving}
            aria-label={t('pages.modals.confirm.closeAria')}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <div className={styles.body}>
          <p id={descriptionId} className={styles.description}>
            {description || t('unsavedDialog.defaultDescription')}
          </p>
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </div>

        <div className={styles.actions}>
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={isSaving}>
            {t('unsavedDialog.keepEditing')}
          </button>
          <button type="button" onClick={() => runGuardedAction(onDiscard)} disabled={isSaving}>
            {t('unsavedDialog.discardAndContinue')}
          </button>
          <button
            type="button"
            className={styles.primary}
            onClick={() => runGuardedAction(onSave)}
            disabled={isSaving}
          >
            {isSaving ? t('unsavedDialog.saving') : t('unsavedDialog.saveAndContinue')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
