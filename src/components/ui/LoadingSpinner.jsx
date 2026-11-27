import styles from './LoadingSpinner.module.css';

function resolveSizeTier(size) {
  if (!Number.isFinite(size) || size <= 36) return 'sm';
  if (size <= 52) return 'md';
  return 'lg';
}

export default function LoadingSpinner({ size = 44, label = '', compact = false }) {
  const sizeTier = resolveSizeTier(size);

  return (
    <div
      className={styles.wrapper}
      data-size={sizeTier}
      role={label ? 'status' : undefined}
      aria-label={label || undefined}
    >
      <svg
        className={styles.ring}
        viewBox="0 0 48 48"
        aria-hidden="true"
      >
        <circle className={styles.track} cx="24" cy="24" r="19" />
        <circle className={styles.arcOuter} cx="24" cy="24" r="19" />
        <circle className={styles.arcInner} cx="24" cy="24" r="13" />
      </svg>

      {!compact && (
        <div className={styles.scanRail} aria-hidden="true">
          <span className={styles.scanSweep} />
        </div>
      )}

      {label && <span className={styles.label}>{label}</span>}
    </div>
  );
}
