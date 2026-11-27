import { memo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { StarIcon } from '../../components/icons';
import { ChartColumns, PosterShelf, RankBars, SectionHeading } from './StatsVisuals';
import ui from './StatsVisuals.module.css';
import styles from './StatsRatingsTab.module.css';

const RATED_STATUS_ORDER = ['COMPLETED', 'WATCHING', 'PAUSED', 'DROPPED', 'PLAN_TO_WATCH'];

function StatsRatingsTab({ stats }) {
  const { t } = useTranslation();
  const [selectedScore, setSelectedScore] = useState(null);
  const [filterMode, setFilterMode] = useState('auto');
  const ratings = stats.ratings || {};

  if (!(ratings.totalRatedSeries > 0)) {
    return (
      <div className={ui.container}>
        <div className={ui.empty} role="status">
          <h3>{t('pages.stats.ratings.emptyTitle')}</h3>
          <p>{t('pages.stats.ratings.emptyDesc')}</p>
        </div>
      </div>
    );
  }

  const histogram = [...(ratings.histogram || [])].sort((a, b) => a.score - b.score);
  const hasReliable =
    (ratings.topRatedGenresReliable?.length || 0) > 0 ||
    (ratings.topRatedStudiosReliable?.length || 0) > 0;
  const useMinTwo = filterMode === 'all' ? false : filterMode === 'minTwo' ? true : hasReliable;

  const displayedGenres = useMinTwo
    ? ratings.topRatedGenresReliable || []
    : ratings.topRatedGenres || [];
  const displayedStudios = useMinTwo
    ? ratings.topRatedStudiosReliable || []
    : ratings.topRatedStudios || [];
  const hasAnyRanked =
    (ratings.topRatedGenres?.length || 0) > 0 || (ratings.topRatedStudios?.length || 0) > 0;

  const allDisplayedScores = [...displayedGenres, ...displayedStudios].map((i) => i.avgScore);
  const minScale = allDisplayedScores.length
    ? Math.min(5, ...allDisplayedScores.map((s) => Math.max(0, Math.floor(s) - 1)))
    : 5;

  const ranking = (items) =>
    items.map((item) => ({
      label: item.name,
      value: item.avgScore,
      displayValue: `★ ${item.avgScore}`,
      meta: t('pages.stats.ratings.ratedSeries', { count: item.count }),
    }));

  const shelfItems =
    selectedScore != null
      ? ratings.seriesByScore?.[selectedScore] || []
      : ratings.masterpieces || [];
  const ratedStatusEntries = RATED_STATUS_ORDER.filter(
    (statusKey) => (ratings.ratedStatusCounts?.[statusKey] || 0) > 0,
  ).map((statusKey) => ({
    key: statusKey,
    count: ratings.ratedStatusCounts[statusKey],
    label: t('pages.stats.library.statusSingle.' + statusKey),
  }));

  return (
    <div className={ui.container}>
      <section className={ui.panel} data-tone="pink" aria-label={t('pages.stats.ratings.distAria')}>
        <SectionHeading
          title={t('pages.stats.ratings.howYouRateTitle')}
          meta={t('pages.stats.ratings.allLibraryMeta')}
          tone="pink"
        />
        <div className={styles.ratingsOverview}>
          <div className={styles.averageScore}>
            <span className={ui.scope}>{t('pages.stats.ratings.yourAvgScore')}</span>
            <strong>
              <StarIcon size={24} className={styles.scoreStar} aria-hidden="true" />
              {ratings.averageScore ?? '—'}
              <small>/ 10</small>
            </strong>
            <div className={styles.ratingKpis}>
              <span>
                {t('pages.stats.ratings.ratedEpisodes', {
                  count: ratings.totalRatedEpisodes || 0,
                })}
              </span>
              {(ratings.totalNotesCount || 0) > 0 && (
                <span>
                  {t('pages.stats.ratings.writtenNotes', { count: ratings.totalNotesCount })}
                </span>
              )}
            </div>
            {ratedStatusEntries.length > 0 && (
              <div className={styles.ratedStatusList}>
                {ratedStatusEntries.map((entry) => (
                  <span
                    key={entry.key}
                    className={styles.ratedStatusPill}
                    data-status={entry.key}
                  >
                    <strong>{entry.count}</strong> {entry.label}
                  </span>
                ))}
              </div>
            )}
            <details className={ui.details}>
              <summary>{t('pages.stats.ratings.howCalculated')}</summary>
              <p>{t('pages.stats.ratings.howCalculatedDesc')}</p>
            </details>
          </div>
          <div className={styles.histogram}>
            <ChartColumns
              label={t('pages.stats.ratings.histLabel')}
              unit={t('pages.stats.library.seriesUnit')}
              color="pink"
              selectedKey={selectedScore}
              onSelect={(item) =>
                setSelectedScore((prev) => (prev === item.key ? null : item.key))
              }
              items={histogram.map((item) => ({
                key: item.score,
                label: String(item.score),
                fullLabel: t('pages.stats.ratings.histScoreLabel', { score: item.score }),
                value: item.count,
              }))}
            />
            <div className={styles.histogramCaption}>
              <span>{t('pages.stats.ratings.histXAxis')} · {t('pages.stats.ratings.histHint')}</span>
              <span>{t('pages.stats.ratings.histYAxis')}</span>
            </div>
          </div>
        </div>
      </section>

      {(selectedScore != null || shelfItems.length > 0) && (
        <section aria-label={t('pages.stats.ratings.favoritesAria')}>
          <SectionHeading
            title={
              selectedScore != null
                ? t('pages.stats.ratings.filteredByScoreTitle', { score: selectedScore })
                : t('pages.stats.ratings.favoritesTitle')
            }
            meta={
              selectedScore != null
                ? t('pages.stats.ratings.filteredByScoreMeta', { count: shelfItems.length })
                : t('pages.stats.ratings.favoritesMeta')
            }
            tone="pink"
          >
            {selectedScore != null && (
              <button
                type="button"
                className={ui.button}
                onClick={() => setSelectedScore(null)}
              >
                <span aria-hidden="true">←</span> {t('pages.stats.ratings.showFavorites9Plus')}
              </button>
            )}
          </SectionHeading>
          <PosterShelf
            id={`stats-ratings-shelf-${selectedScore ?? 'favorites'}`}
            label={
              selectedScore != null
                ? t('pages.stats.ratings.filteredByScoreTitle', { score: selectedScore })
                : t('pages.stats.ratings.favoritesShelfLabel')
            }
            items={shelfItems}
            badge={(item) => `★ ${item.score}`}
            meta={(item) => (item.year ? `${item.type || 'TV'} · ${item.year}` : item.type || 'TV')}
          />
        </section>
      )}

      {hasAnyRanked && (
        <section aria-label={t('pages.stats.ratings.topRatedAria')}>
          <SectionHeading
            title={t('pages.stats.ratings.topRatedTitle')}
            meta={t('pages.stats.ratings.topRatedMeta', { min: minScale })}
            tone="pink"
          >
            {hasReliable && (
              <div
                className={ui.controls}
                role="group"
                aria-label={t('pages.stats.ratings.filterGroupAria')}
              >
                <button
                  type="button"
                  className={ui.button}
                  aria-pressed={useMinTwo}
                  onClick={() => setFilterMode('minTwo')}
                >
                  {t('pages.stats.ratings.filterMinTwo')}
                </button>
                <button
                  type="button"
                  className={ui.button}
                  aria-pressed={!useMinTwo}
                  onClick={() => setFilterMode('all')}
                >
                  {t('pages.stats.ratings.filterAll')}
                </button>
              </div>
            )}
          </SectionHeading>
          <div className={ui.twoColumns}>
            {(ratings.topRatedGenres?.length || 0) > 0 && (
              <div className={ui.panel} data-tone="pink">
                <SectionHeading title={t('pages.stats.ratings.byGenre')} tone="pink" />
                {displayedGenres.length > 0 ? (
                  <RankBars
                    items={ranking(displayedGenres)}
                    maxValue={10}
                    minScale={minScale}
                    unit=""
                    color="pink"
                  />
                ) : (
                  <p className={ui.scope}>{t('pages.stats.ratings.noneWithMinTwo')}</p>
                )}
              </div>
            )}
            {(ratings.topRatedStudios?.length || 0) > 0 && (
              <div className={ui.panel} data-tone="pink">
                <SectionHeading title={t('pages.stats.ratings.byStudio')} tone="pink" />
                {displayedStudios.length > 0 ? (
                  <RankBars
                    items={ranking(displayedStudios)}
                    maxValue={10}
                    minScale={minScale}
                    unit=""
                    color="pink"
                  />
                ) : (
                  <p className={ui.scope}>{t('pages.stats.ratings.noneWithMinTwo')}</p>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

StatsRatingsTab.propTypes = { stats: PropTypes.object.isRequired };

export default memo(StatsRatingsTab);
