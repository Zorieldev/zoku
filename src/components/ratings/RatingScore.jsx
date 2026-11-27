import { useTranslation } from 'react-i18next';
import { normalizeRatingScore, getRatingCategoryId } from '../../utils/ratings';
import UnratedIndicator from '../ui/UnratedIndicator';
import { StarIcon } from '../icons/StarIcon';
import styles from './RatingScore.module.css';

export default function RatingScore({ score, preview = false, variant = 'plain' }) {
  const { t } = useTranslation();
  const normalized = normalizeRatingScore(score);
  const previewPrefix = preview ? t('pages.ratings.previewPrefix') : '';
  const ratingText = normalized === null
    ? t('pages.ratings.unrated')
    : t('pages.ratings.yourRating', { score: normalized.toFixed(1) });
  if (variant === 'summary') return <span role="img" className={`${styles.summary} ${normalized === null ? styles.empty : ''}`} data-rating={getRatingCategoryId(normalized)} aria-label={`${previewPrefix}${ratingText}`}>
    <StarIcon size="1em" className={styles.star} fill={normalized === null ? 'none' : 'currentColor'} />{normalized !== null && <span className={styles.value}>{normalized.toFixed(1)}</span>}
  </span>;
  if (normalized === null) return <UnratedIndicator />;
  return <span role="img" className={styles.score} data-rating={getRatingCategoryId(normalized)} aria-label={`${previewPrefix}${ratingText}`}>{normalized.toFixed(1)}</span>;
}
