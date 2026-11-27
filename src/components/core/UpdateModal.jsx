import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { openUrl } from '@tauri-apps/plugin-opener';
import { useOptionalUpdater } from '../../context/UpdaterContext';
import { ZOKU_RELEASES_URL } from '../../services/updater';
import { AlertCircleIcon, CloseIcon, LinkIcon } from '../icons';
import styles from './UpdateModal.module.css';

export function UpdateModal() {
  const { t } = useTranslation();
  const updater = useOptionalUpdater();
  const dialogRef = useRef(null);
  const downloadBtnRef = useRef(null);
  const [openingRelease, setOpeningRelease] = useState(false);
  const [openError, setOpenError] = useState('');

  const isOpen = Boolean(updater?.isModalOpen && updater?.availableUpdate);
  const availableUpdate = updater?.availableUpdate;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if (isOpen) {
      setOpenError('');
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
        downloadBtnRef.current?.focus();
      }
      return;
    }

    if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen]);

  if (!updater || !availableUpdate) return null;

  const handleDialogCancel = () => {
    updater.dismissModal();
  };

  const handleDialogClose = () => {
    if (updater.isModalOpen) {
      updater.dismissModal();
    }
  };

  const handleOpenDownload = async () => {
    if (openingRelease) return;
    setOpeningRelease(true);
    setOpenError('');
    try {
      await openUrl(availableUpdate.releaseUrl || ZOKU_RELEASES_URL);
      updater.dismissModal();
    } catch (error) {
      console.error('[UpdateModal] No se pudo abrir GitHub Releases:', error);
      setOpenError(t('updater.errors.openReleasesFailed'));
    } finally {
      setOpeningRelease(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="update-modal-title"
      onCancel={handleDialogCancel}
      onClose={handleDialogClose}
    >
      <div className={styles.topDock}>
        <span className={styles.kicker}>{t('updater.modal.kicker')}</span>
        <div className={styles.topDockRight}>
          <span className={styles.versionPill}>
            {availableUpdate.currentVersion
              ? `v${availableUpdate.currentVersion} → v${availableUpdate.version}`
              : `v${availableUpdate.version}`}
          </span>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={updater.dismissModal}
            aria-label={t('updater.modal.closeAria')}
          >
            <CloseIcon size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={styles.titleGroup}>
        <h2 id="update-modal-title" className={styles.title}>
          {t('updater.modal.title', { version: availableUpdate.version })}
        </h2>
        <p className={styles.subtitle}>{t('updater.modal.subtitle')}</p>
      </div>

      <div className={styles.notesCard}>
        <div className={styles.notesHeader}>
          <span>{t('updater.modal.notesTitle')}</span>
          <span className={styles.notesBadge}>v{availableUpdate.version}</span>
        </div>
        <div className={styles.notesBody}>
          {availableUpdate.body || t('updater.modal.noNotes')}
        </div>
      </div>

      {openError && (
        <div className={styles.errorBox} role="alert">
          <AlertCircleIcon size={15} aria-hidden="true" />
          <span>{openError}</span>
        </div>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.skipBtn}
          onClick={updater.skipAvailableVersion}
        >
          {t('updater.modal.skipButton')}
        </button>
        <div className={styles.rightActions}>
          <button
            type="button"
            className={styles.laterBtn}
            onClick={updater.dismissModal}
          >
            {t('updater.modal.laterButton')}
          </button>
          <button
            ref={downloadBtnRef}
            type="button"
            className={styles.downloadBtn}
            onClick={() => void handleOpenDownload()}
            disabled={openingRelease}
          >
            <LinkIcon size={15} aria-hidden="true" />
            <span>{t('updater.modal.downloadButton')}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}

export default UpdateModal;
