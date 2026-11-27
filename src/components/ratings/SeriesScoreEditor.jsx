import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { getSeriesScoreBreakdown } from '../../utils/ratings';
import RatingScore from './RatingScore';
import RatingSelector from './RatingSelector';
import RatingBadge from './RatingBadge';
import styles from './SeriesReview.module.css';

export default function SeriesScoreEditor({ anime, session, preview = false }) {
  const { t } = useTranslation();
  const methodId = useId();
  const categoryId = useId();
  const { mode, score } = session.value;
  const effective = mode === 'manual' ? score : getSeriesScoreBreakdown({ ...anime, userScoreMode: mode }).effective;
  const changeMode = (next) => {
    if (!session.editable || next === mode) return;
    session.update({ mode: next });
  };
  return <div className={styles.scoreEditor}>
    <fieldset className={styles.method} disabled={!session.editable}>
      <legend>{t('pages.ratings.seriesScore.legend')}</legend>
      <div className={styles.methods}>
        {[
          ['episode_average', t('pages.ratings.seriesScore.average')],
          ['manual', t('pages.ratings.seriesScore.manual')],
        ].map(([value, label]) => <label key={value} className={styles.methodOption}>
          <input type="radio" name={`series-mode-${methodId}`} value={value} checked={mode === value} onChange={() => changeMode(value)} />
          <span>{label}</span>
        </label>)}
      </div>
    </fieldset>
    <div className={styles.result}>
      <RatingScore variant="summary" score={effective} preview={preview} />
      <span className={styles.resultCategory}>{mode === 'manual' && <RatingBadge score={score} id={categoryId} />}</span>
    </div>
    <div className={styles.sliderArea}>
      {mode === 'manual' && <RatingSelector label={t('pages.ratings.seriesScore.selectorLabel')} value={score} showValue={false} descriptionId={categoryId} onChange={(next) => { if (session.editable) session.update({ score: next }); }} disabled={!session.editable} onInteractionStart={session.onInteractionStart} onInteractionEnd={session.onInteractionEnd} />}
    </div>
  </div>;
}
