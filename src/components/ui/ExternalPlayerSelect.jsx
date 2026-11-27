import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_PLAYER_CATALOG, isSupportedTelemetryPlayer } from '../../utils/playerDetection';
import styles from './ExternalPlayerSelect.module.css';

function Badge({ supported }) {
  const { t } = useTranslation();
  return <span className={styles.badge} data-supported={supported}>{supported ? t('pages.modals.telemetryBadge') : t('pages.modals.noTelemetryBadge')}</span>;
}

export default function ExternalPlayerSelect({
  id,
  value,
  onChange,
  disabled,
  describedBy,
  otherPlayer = null,
  otherPlayers = [],
}) {
  const { t } = useTranslation();
  const uid = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const options = useMemo(() => {
    const list = SUPPORTED_PLAYER_CATALOG.map(item => ({ key: item.key, label: item.label, supported: true }));
    const seen = new Set(list.map(item => item.key));
    const extras = [...(Array.isArray(otherPlayers) ? otherPlayers : []), ...(otherPlayer ? [otherPlayer] : [])];
    for (const item of extras) {
      if (
        item?.key &&
        item?.label &&
        item.key !== 'other' &&
        !isSupportedTelemetryPlayer(item.key) &&
        !seen.has(item.key)
      ) {
        seen.add(item.key);
        list.push({ key: item.key, label: item.label, supported: false });
      }
    }
    list.push({ key: 'other', label: t('common.otherPlayer'), supported: false });
    return list;
  }, [otherPlayer, otherPlayers, t]);
  const selected = options.find(option => option.key === value) || options.at(-1);
  const safeHighlight = Math.min(Math.max(0, highlight), options.length - 1);
  const expanded = open && !disabled;
  const show = () => { setHighlight(Math.max(0, options.indexOf(selected))); setOpen(true); };
  const choose = index => { setOpen(false); onChange(options[index].key); };
  useLayoutEffect(() => {
    if (!expanded) return;
    const place = () => {
      const triggerEl = trigger.current;
      const menuEl = menu.current;
      if (!triggerEl || !menuEl) return;
      const rect = triggerEl.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      const down = below >= 240 || below >= above;
      menuEl.style.left = `${Math.max(8, rect.left)}px`;
      menuEl.style.width = `${Math.min(rect.width, window.innerWidth - 16)}px`;
      menuEl.style.top = down ? `${rect.bottom + 6}px` : '';
      menuEl.style.bottom = down ? '' : `${window.innerHeight - rect.top + 6}px`;
      menuEl.style.maxHeight = `${Math.max(40, (down ? below : above) - 14)}px`;
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [expanded]);
  useEffect(() => {
    if (!expanded) return;
    const outside = event => {
      if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [expanded]);
  useEffect(() => {
    if (expanded) menu.current?.children[safeHighlight]?.scrollIntoView?.({ block: 'nearest' });
  }, [expanded, safeHighlight]);
  const keyDown = event => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!expanded) show();
      else setHighlight(index => event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : (Math.min(Math.max(0, index), options.length - 1) + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (expanded) choose(safeHighlight); else show();
    } else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    else if (event.key === 'Tab') setOpen(false);
    else if (event.key.length === 1) {
      const index = options.findIndex(option => option.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (index >= 0) { event.preventDefault(); setHighlight(index); setOpen(true); }
    }
  };
  return <>
    <button ref={trigger} id={id} type="button" role="combobox" value={selected.key} disabled={disabled}
      className={styles.trigger} aria-haspopup="listbox" aria-expanded={expanded}
      aria-controls={expanded ? uid : undefined} aria-owns={expanded ? uid : undefined}
      aria-describedby={describedBy}
      aria-activedescendant={expanded ? `${uid}-${safeHighlight}` : undefined}
      onClick={() => expanded ? setOpen(false) : show()} onKeyDown={keyDown}
      onBlur={() => setOpen(false)}>
      <span>{selected.label}</span><Badge supported={selected.supported} />
      <span aria-hidden="true" className={styles.chevron}>⌄</span>
    </button>
    {expanded && createPortal(<div ref={menu} id={uid} role="listbox" tabIndex={-1} aria-label={t('pages.modals.externalPlayerAria')}
      className={styles.menu} onMouseDown={event => event.preventDefault()}>
      {options.map((option, index) => <div key={option.key} id={`${uid}-${index}`} role="option"
        aria-selected={option.key === selected.key} aria-label={option.label} className={styles.option} tabIndex={-1}
        data-highlighted={safeHighlight === index} onPointerMove={() => setHighlight(index)}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(index); }
        }}
        onMouseDown={event => event.preventDefault()} onClick={() => choose(index)}>
        <span>{option.label}</span><Badge supported={option.supported} />
      </div>)}
    </div>, document.body)}
  </>;
}
