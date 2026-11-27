import Tooltip from "../ui/Tooltip";
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import RatingBadge from './RatingBadge';
import ScoreSlider from './ScoreSlider';
import { incrementRating, normalizeRatingScore, getRatingCategoryId } from '../../utils/ratings';
import { useRatingStep } from '../../hooks/useRatingInput';
import styles from './RatingSelector.module.css';

function RatingSelector({ value, onChange, label, compact = false, readOnly = false, disabled = false, showValue = true, descriptionId, onInteractionStart, onInteractionEnd }) {
  const { t } = useTranslation();
  const resolvedLabel = label ?? t('pages.ratings.scoreLabel');
  const normalizedValue = normalizeRatingScore(value);
  const categoryId = useId();
  const step = useRatingStep();

  const handleClear = () => {
    if (readOnly || disabled) return;
    onChange(null);
  };

  if (compact) {
    return (
      <fieldset className={styles.fieldset}>
        <legend className={styles.srOnly}>{resolvedLabel}</legend>
        <div className={styles.compactRow}>
          <Tooltip content={t('pages.ratings.decreaseStep', { step: step.toFixed(1) })}>
            <button
              type="button"
              className={styles.stepCircle}
              disabled={readOnly || disabled}
              onClick={() => {
                if (readOnly || disabled) return;
                const current = normalizedValue ?? 5.0;
                onChange(incrementRating(current, -1, step) || null);
              }}
              aria-label={t('pages.ratings.decreaseAria', { step: step.toFixed(1) })}
            >
              −
            </button>
          </Tooltip>
          <span role="img" aria-label={`${resolvedLabel}: ${normalizedValue === null ? t('pages.ratings.notRated') : t('pages.ratings.scoreOfTen', { score: normalizedValue.toFixed(1) })}`} aria-describedby={normalizedValue === null ? undefined : categoryId}>
            <span className={styles.valueGroup} aria-hidden="true">
              <span data-rating={getRatingCategoryId(normalizedValue)} className={styles.bigScore}>{normalizedValue != null ? normalizedValue.toFixed(1) : '—'}</span>
              <span className={styles.category}><RatingBadge score={normalizedValue} id={categoryId} /></span>
            </span>
          </span>
          <Tooltip content={t('pages.ratings.increaseStep', { step: step.toFixed(1) })}>
            <button
              type="button"
              className={styles.stepCircle}
              disabled={readOnly || disabled}
              onClick={() => {
                if (readOnly || disabled) return;
                const current = normalizedValue ?? 5.0;
                onChange(incrementRating(current, 1, step));
              }}
              aria-label={t('pages.ratings.increaseAria', { step: step.toFixed(1) })}
            >
              +
            </button>
          </Tooltip>
        </div>
      </fieldset>
    );
  }

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.srOnly}>{resolvedLabel}</legend>
      <div
        className={`${styles.ratingRow} ${showValue ? '' : styles.controlsOnly}`}
        data-drag-scroll-ignore={readOnly ? undefined : 'rating-controls'}
      >
        {showValue && <span className={styles.valueGroup} aria-hidden="true">
          <span data-rating={getRatingCategoryId(normalizedValue)} className={styles.rowScore}>{normalizedValue != null ? normalizedValue.toFixed(1) : '—'}</span>
          <span className={styles.category}><RatingBadge score={normalizedValue} id={categoryId} /></span>
        </span>}
        <ScoreSlider value={normalizedValue} onChange={onChange} label={resolvedLabel} descriptionId={normalizedValue === null ? undefined : descriptionId || (showValue ? categoryId : undefined)} readOnly={readOnly} disabled={disabled} className={styles.fluidSlider} onInteractionStart={onInteractionStart} onInteractionEnd={onInteractionEnd} />
        <Tooltip content={t('pages.ratings.clearScore')} className={styles.clearControl}>
          <button
            type="button"
            className={styles.clearBtn}
            onClick={handleClear}
            disabled={readOnly || disabled || normalizedValue === null}
            aria-label={t('pages.ratings.clearScore')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m16 3 5 5-10 10H6l-4-4L13 3a2 2 0 0 1 3 0Z" /><path d="m7 9 8 8M11 21h10" /></svg>
          </button>
        </Tooltip>
      </div>
    </fieldset>
  );
}

export default RatingSelector;
