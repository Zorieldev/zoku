import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRatingInput } from '../../hooks/useRatingInput';
import { getRatingCategoryId } from '../../utils/ratings';
import styles from './ScoreSlider.module.css';

function ScoreSlider({
  value,
  onChange,
  label,
  descriptionId,
  readOnly = false,
  disabled = false,
  className = '',
  onInteractionStart,
  onInteractionEnd,
}) {
  const { t } = useTranslation();
  const trackRef = useRef(null);
  const pct = value != null ? (value / 10) * 100 : 0;

  useLayoutEffect(() => {
    trackRef.current?.style.setProperty('--slider-pct', `${pct}%`);
  }, [pct]);

  const { isDragging, handlePointerDown, handleKeyDown, handleKeyUp, handleBlur } = useRatingInput({
    trackRef,
    value,
    onChange,
    readOnly: readOnly || disabled,
    onInteractionStart,
    onInteractionEnd,
  });

  return (
    <div
      ref={trackRef}
      data-rating={getRatingCategoryId(value)}
      className={`${styles.slider} ${className} ${readOnly ? styles.sliderReadOnly : ''} ${isDragging ? styles.sliderActive : ''}`.trim()}
      data-drag-scroll-ignore={readOnly ? undefined : 'rating-slider'}
      onPointerDown={readOnly || disabled ? undefined : handlePointerDown}
      onWheel={readOnly ? undefined : (e) => e.preventDefault()}
      role={readOnly ? 'img' : 'slider'}
      tabIndex={readOnly || disabled ? undefined : 0}
      aria-disabled={disabled || undefined}
      aria-describedby={descriptionId}
      aria-label={readOnly
        ? `${label}: ${value != null ? t('pages.ratings.scoreOfTen', { score: value.toFixed(1) }) : t('pages.ratings.notRated')}`
        : label}
      aria-valuemin={readOnly ? undefined : 0}
      aria-valuemax={readOnly ? undefined : 10}
      aria-valuenow={readOnly ? undefined : value ?? 0}
      aria-valuetext={readOnly ? undefined : value != null ? t('pages.ratings.scoreOfTen', { score: value.toFixed(1) }) : t('pages.ratings.notRated')}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={handleBlur}
    >
      <div className={styles.sliderTrackBg} />
      <div className={styles.sliderTrackFill} />
      {!readOnly && <div className={styles.sliderThumb} />}
    </div>
  );
}

export default ScoreSlider;
