import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPlaybackCardPresentation } from '../../utils/playbackCardPresentation';
import Tooltip from '../ui/Tooltip';
import styles from './PlaybackStatusBar.module.css';

// Este reloj actualiza solo la región de telemetría; nunca ejecuta I/O del reproductor.
export default function PlaybackTelemetry({ episode, showTimer, showProgressBar, active, announcementIdentity, thresholdPercent = episode?.thresholdPercent ?? 80, automaticMarking = true }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => performance.now());
  const [visible, setVisible] = useState(() => !document.hidden);
  const source = episode?.liveTelemetry || episode?.estimatedWatch;
  const timestamp = source?.receivedAtMonotonic ?? source?.updatedAt;
  const sourceAge = source?.sampleAgeMs || 0;
  const presentation = getPlaybackCardPresentation(episode, Math.max(now, performance.now()));
  const { valid, tick, expiresAt: expiryAt } = presentation;
  const identity = `${episode?.animeId}:${episode?.epNumber}:${episode?.filePath}`;
  const showThreshold = presentation.mode === 'telemetry' && automaticMarking &&
    Number.isFinite(thresholdPercent) && thresholdPercent > 0 && thresholdPercent <= 100;
  const thresholdLabel = t('pages.playback.thresholdLabel', { percent: thresholdPercent });

  useEffect(() => {
    const updateVisibility = () => {
      setVisible(!document.hidden);
      setNow(performance.now());
    };
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useEffect(() => {
    if (!active || !visible || !valid) return undefined;
    setNow(performance.now());
    if (!tick || (!showTimer && !showProgressBar)) {
      if (expiryAt == null) return undefined;
      const expiry = setTimeout(() => setNow(performance.now()), Math.max(1, expiryAt - performance.now()));
      return () => clearTimeout(expiry);
    }
    const interval = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(interval);
  }, [active, visible, identity, timestamp, sourceAge, valid, tick, expiryAt, showTimer, showProgressBar]);

  return <>
    <div className={styles.zoneTelemetry} data-state={presentation.state}>
      <div className={styles.telemetryHeader}>
        <Tooltip content={presentation.description}>
          <span className={styles.stateBadge}>
            <span aria-hidden="true">{presentation.state === 'playing' ? '▶' : presentation.state === 'paused' ? 'Ⅱ' : presentation.state === 'detecting' ? '◌' : ''}</span>
            {presentation.label}
          </span>
        </Tooltip>
        {showTimer && <span className={styles.playbackTime}>{presentation.time}</span>}
      </div>
      {showProgressBar && <div className={styles.progressTrack}>
        <progress className={styles.playbackProgress} max="100" value={presentation.percent}
          aria-label={presentation.progressLabel || t('pages.playback.progressLabel')} aria-valuetext={presentation.progressValueText || (presentation.valid ? presentation.time : t('pages.playback.noTelemetry'))} />
        {showThreshold && <svg className={styles.watchThreshold} role="img" aria-label={thresholdLabel} focusable="false">
          <title>{thresholdLabel}</title>
          <line x1={`${thresholdPercent}%`} x2={`${thresholdPercent}%`} y1="0" y2="10" />
        </svg>}
      </div>}
    </div>
    {active && <span className={styles.liveRegion} role="status" aria-live="polite" aria-atomic="true">
      {announcementIdentity}, {presentation.label.toLowerCase()}.
    </span>}
  </>;
}
