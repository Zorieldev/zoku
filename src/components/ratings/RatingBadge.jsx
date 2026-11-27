import { useTranslation } from 'react-i18next';
import { getRatingCategory } from '../../utils/ratings';
import styles from './RatingBadge.module.css';
export default function RatingBadge({ score, id }) {
  const { t } = useTranslation();
  const category = getRatingCategory(score);
  if (!category) return null;
  return (
    <span id={id} className={styles.badge} data-rating={category.id}>
      {t(`pages.ratings.categories.${category.id}`)}
    </span>
  );
}
