import { useTranslation } from 'react-i18next';
import { StarIcon } from '../icons/StarIcon';
import styles from './UnratedIndicator.module.css';

export default function UnratedIndicator() {
  const { t } = useTranslation();
  const label = t('pages.ratings.unrated');
  return (
    <span className={styles.indicator} data-rating="unrated" role="img" aria-label={label}>
      <StarIcon size="1em" />
    </span>
  );
}
