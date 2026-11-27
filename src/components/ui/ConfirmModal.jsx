import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import styles from './ConfirmModal.module.css';
import { AlertCircleIcon, CloseIcon, FolderIcon, FileTextIcon } from '../icons';

function ConfirmModal({
  isOpen = true,
  title,
  subtitle,
  message,
  reasons = [],
  files,
  filesList = [],
  onConfirm,
  onCancel,
  isLoading = false,
  loadingLabel,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  badge,
  kicker,
  safeNote,
  dangerNote,
  hideCancel = false,
  hideClose = false,
  warningBanner,
  returnFocusRef,
}) {
  const { t } = useTranslation();
  const modalRef = useRef(null);
  const confirmLockRef = useRef(false);
  const resolvedLoadingLabel = loadingLabel ?? t('pages.modals.confirm.loadingDefault');
  const resolvedConfirmLabel = confirmLabel ?? t('pages.modals.confirm.confirmDefault');
  const resolvedCancelLabel = cancelLabel ?? t('pages.modals.confirm.cancelDefault');
  const closeAriaLabel = t('pages.modals.confirm.closeAria');

  const explicitKicker = kicker || null;

  useEffect(() => {
    if (!isOpen || !isLoading) {
      confirmLockRef.current = false;
    }
  }, [isOpen, isLoading]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!isLoading && onCancel) {
          onCancel();
        }
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll(
          'button:not([disabled]), [tabindex="0"]',
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === modalRef.current) {
            last.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === last) {
            first.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  useLayoutEffect(() => {
    if (!isOpen || !modalRef.current) return;
    const modal = modalRef.current;
    const previousFocus = document.activeElement;
    const fallbackFocus = returnFocusRef?.current;
    const focusable = modal.querySelector(
      `button:not([disabled]):not([data-confirm-close])`,
    );
    if (focusable) {
      focusable.focus();
    } else {
      modal.focus();
    }
    return () => {
      const shouldRestore = modal.contains(document.activeElement);
      if (!shouldRestore) return;
      queueMicrotask(() => {
        if (document.activeElement !== document.body && document.activeElement?.isConnected) return;
        const target = previousFocus?.isConnected && previousFocus !== document.body ? previousFocus : fallbackFocus;
        target?.focus({ preventScroll: true });
      });
    };
  }, [isOpen, returnFocusRef]);

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget && !isLoading && onCancel) {
      onCancel();
    }
  };

  const activeFiles = files || filesList || [];

  // Safe Note: solo si se pasa explícitamente safeNote, o si hay razones de progreso virtual Y no se borran archivos en disco
  const defaultSafeNote = t('pages.modals.confirm.safeNote');
  const displaySafeNote =
    safeNote !== undefined
      ? safeNote
      : !dangerNote && activeFiles.length === 0 && Array.isArray(reasons) && reasons.length > 0
        ? defaultSafeNote
        : null;

  // Danger Note: si es string, ese texto. Si es true (o hay archivos para borrado físico y no hay safeNote explícito), nota destructiva
  const defaultDangerNote = t('pages.modals.confirm.dangerNote');
  const displayDangerNote =
    dangerNote === false
      ? null
      : typeof dangerNote === 'string'
        ? dangerNote
        : dangerNote || (activeFiles.length > 0 && !safeNote)
          ? defaultDangerNote
          : null;

  const warningText = warningBanner || (subtitle && subtitle.includes('⚠️') ? subtitle.replace('⚠️', '').trim() : null);
  const showSubtitle = subtitle && !subtitle.includes('⚠️');

  const modalElement = (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- backdrop de modal
    <div className={styles.overlay} onClick={handleBackdropClick} data-drag-scroll-ignore>
      <div
        className={styles.modal}
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby={message ? 'confirm-modal-message' : undefined}
        tabIndex="-1"
      >
        <div className={styles.topDock}>
          {explicitKicker ? (
            <span className={styles.kicker}>{explicitKicker}</span>
          ) : (
            <h2 id="confirm-modal-title" className={styles.title}>
              {title}
            </h2>
          )}

          <div className={styles.topDockRight}>
            {badge && <span className={styles.statusPill}>{badge}</span>}

            {!hideClose && (
              <button
                type="button"
                className={styles.closeBtn}
                data-confirm-close
                onClick={onCancel}
                disabled={isLoading}
                aria-label={closeAriaLabel}
              >
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        </div>

        {((explicitKicker && title) || showSubtitle) && (
          <div className={styles.titleGroup}>
            {explicitKicker && (
              <h2 id="confirm-modal-title" className={styles.title}>
                {title}
              </h2>
            )}
            {showSubtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
        )}

        {warningText && (
          <div className={styles.warningBanner} role="alert">
            <span className={styles.warningBannerIcon} aria-hidden="true">
              <AlertCircleIcon size={16} />
            </span>
            <span>{warningText}</span>
          </div>
        )}

        {(message || activeFiles.length > 0) && (
          <div className={styles.targetCard}>
            {message && (
              <div id="confirm-modal-message" className={styles.targetMessage}>
                <span className={styles.targetMessageIcon} aria-hidden="true">
                  <FolderIcon size={18} />
                </span>
                <span>{message}</span>
              </div>
            )}
            
            {activeFiles.length > 0 && (
              <div className={styles.fileListContainer}>
                <div className={styles.fileListHeader}>
                  <span>{t('pages.modals.confirm.filesOnDisk')}</span>
                  <span className={styles.fileListBadge}>{activeFiles.length}</span>
                </div>
                <ul className={styles.fileList}>
                  {activeFiles.map((file, idx) => {
                    const fileName =
                      typeof file === 'string' ? file : file.name || file.path || t('pages.modals.confirm.fileFallback', { index: idx + 1 });
                    return (
                      <li key={idx} className={styles.fileItem}>
                        <span className={styles.fileItemIcon} aria-hidden="true">
                          <FileTextIcon size={14} />
                        </span>
                        <span className={styles.fileItemText}>{fileName}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}

        {Array.isArray(reasons) && reasons.length > 0 && (
          <div className={styles.impactContainer}>
            <div className={styles.impactHeader}>{t('pages.modals.confirm.associatedData')}</div>
            <ul className={styles.impactList}>
              {reasons.map((reason, idx) => (
                <li key={reason.type || idx} className={styles.impactItem}>
                  <span className={styles.impactBullet} aria-hidden="true">
                    ·
                  </span>
                  <span className={styles.impactText}>{reason.label}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {displaySafeNote && (
          <div className={styles.safeNote} role="status">
            <span className={styles.safeNoteIcon} aria-hidden="true">
              ℹ
            </span>
            <span>{displaySafeNote}</span>
          </div>
        )}

        {displayDangerNote && (
          <div className={styles.dangerNote} role="alert">
            <span className={styles.dangerNoteIcon} aria-hidden="true">
              ⚠
            </span>
            <span>{displayDangerNote}</span>
          </div>
        )}

        <div className={styles.actions}>
          {!hideCancel && (
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onCancel}
              disabled={isLoading}
            >
              {resolvedCancelLabel}
            </button>
          )}

          <button
            type="button"
            className={[
              styles.confirmBtn,
              variant === 'danger' && styles.confirmBtnDanger,
              variant === 'warning' && styles.confirmBtnWarning,
              variant === 'primary' && styles.confirmBtnPrimary,
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => {
              if (isLoading || confirmLockRef.current) return;
              confirmLockRef.current = true;
              try {
                Promise.resolve(onConfirm?.()).finally(() => {
                  confirmLockRef.current = false;
                });
              } catch (error) {
                confirmLockRef.current = false;
                throw error;
              }
            }}
            disabled={isLoading}
          >
            {isLoading ? (
              <span className={styles.loadingWrapper}>
                <span className={styles.spinner} aria-hidden="true" />
                <span>{resolvedLoadingLabel}</span>
              </span>
            ) : (
              resolvedConfirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalElement, document.body);
  }

  return modalElement;
}

export default memo(ConfirmModal);
