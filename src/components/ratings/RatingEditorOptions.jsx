import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SettingsIcon from '../icons/SettingsIcon';
import { ChevronDownIcon } from '../icons/ChevronDownIcon';
import styles from './EpisodeRatingEditor.module.css';

export default function RatingEditorOptions({ mode, onModeChange, disabled, onDiscard, canDiscard }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const root = useRef(null), trigger = useRef(null);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    root.current?.querySelector('[aria-checked="true"]')?.focus();
    const dismiss = (event) => {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        event.preventDefault(); event.stopPropagation();
        setOpen(false); trigger.current?.focus();
      } else if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', dismiss); };
  }, [open]);
  return <div className={styles.optionsRoot} ref={root} onBlur={(event) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button type="button" ref={trigger} className={styles.settingsBtn} aria-label={t('pages.ratings.options.aria')} aria-haspopup="menu" aria-expanded={open && !disabled} disabled={disabled} onClick={() => setOpen((value) => !value)}><SettingsIcon /></button>
    {open && !disabled && <div className={styles.optionsMenu} role="menu" tabIndex={-1} aria-label={t('pages.ratings.options.aria')} onKeyDown={(event) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const items = [...root.current.querySelectorAll('[role="menuitemradio"], [role="menuitem"]')];
      const index = items.indexOf(document.activeElement);
      items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }}>
      {[['criteria', t('pages.ratings.options.criteria')], ['simple', t('pages.ratings.options.simple')]].map(([value, label]) => <button type="button" role="menuitemradio" aria-checked={mode === value} key={value} onClick={() => { if (value !== mode) onModeChange(value); close(); }}>
        <span className={styles.optionCheck} aria-hidden="true">{mode === value ? '✓' : ''}</span>{label}
      </button>)}
      {canDiscard && <button type="button" role="menuitem" onClick={() => { close(); void onDiscard?.(); }}>{t('pages.ratings.options.discard')}</button>}
      <div role="separator" className={styles.optionsDivider} />
      <Link role="menuitem" to="/configuration#ratings" onClick={close}>{t('pages.ratings.options.configure')}<ChevronDownIcon size={12} className={styles.optionsArrow} /></Link>
    </div>}
  </div>;
}
