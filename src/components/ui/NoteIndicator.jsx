import { useTranslation } from 'react-i18next';
import styles from './NoteIndicator.module.css';

export default function NoteIndicator({ comment, compact = false }) {
  const { t } = useTranslation();
  if (typeof comment !== 'string' || !comment.trim()) return null;

  return (
    <span className={compact ? styles.dot : styles.note} role="img" aria-label={t('common.hasNote')}>
      {!compact && (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
          <path d="M4 2.5h6l2.5 2.5v8.5H4zM9.5 2.5v3h3M6 8h4.5M6 10.5h3" />
        </svg>
      )}
    </span>
  );
}
