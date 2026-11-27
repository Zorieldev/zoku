import { memo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Tooltip from '../../components/ui/Tooltip';
import { PosterShelf, RankBars, SectionHeading } from './StatsVisuals';
import ui from './StatsVisuals.module.css';
import styles from './StatsLibraryTab.module.css';

const STATUSES = [
  { key: 'WATCHING', color: 'var(--yellow)' },
  { key: 'COMPLETED', color: 'var(--green)' },
  { key: 'PLAN_TO_WATCH', color: 'var(--text-dim)' },
  { key: 'PAUSED', color: 'var(--cyan)' },
  { key: 'DROPPED', color: 'var(--pink)' },
];

function StatsLibraryTab({ stats }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [hoveredStatus, setHoveredStatus] = useState(null);
  const status = stats.statusBreakdown || {};
  const total = STATUSES.reduce((sum, item) => sum + (status[item.key] || 0), 0);
  const stalled = stats.silentlyStalled || [];
  const types = stats.typeDistribution || [];
  const decades = stats.decadeDistribution || [];
  const studios = stats.topStudios || [];
  const watchingGenres = stats.favoriteGenre?.watching?.all || [];
  const seenGenres = stats.favoriteGenre?.general?.all || [];
  const seasonal = stats.seasonalFollowRate;
  const originScope = t('pages.stats.originScopes.' + (stats.activeOrigin || 'all'));
  let offset = 0;
  const segments = STATUSES.map((item) => {
    const share = total ? ((status[item.key] || 0) / total) * 100 : 0;
    const segment = {
      ...item,
      label: t('pages.stats.library.statuses.' + item.key),
      count: status[item.key] || 0,
      share,
      offset,
    };
    offset += share;
    return segment;
  });

  if (!total) {
    return (
      <div className={ui.container}>
        <div className={ui.empty} role="status">
          <h3>{t('pages.stats.library.emptyTitle')}</h3>
          <p>{t('pages.stats.library.emptyDesc')}</p>
          <button type="button" className={ui.button} onClick={() => navigate('/discover')}>
            {t('pages.stats.exploreCatalog')}
          </button>
        </div>
      </div>
    );
  }

  const activeSegment = segments.find((seg) => seg.key === hoveredStatus) || null;

  const handleDonutMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = ((event.clientX - rect.left) / rect.width) * 160 - 80;
    const dy = ((event.clientY - rect.top) / rect.height) * 160 - 80;
    const dist = Math.hypot(dx, dy);
    if (dist < 44 || dist > 72) {
      setHoveredStatus(null);
      return;
    }
    const angleDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
    const pct = (angleDeg / 360) * 100;
    const hit = segments.find((seg) => seg.share > 0 && pct >= seg.offset && pct <= seg.offset + seg.share);
    setHoveredStatus(hit ? hit.key : null);
  };

  const genreBars = (items) =>
    items.slice(0, 6).map((item) => ({ label: item.name, value: item.count }));

  const completedCount = status.COMPLETED || 0;
  const droppedCount = stats.dropRate?.dropped ?? (status.DROPPED || 0);
  const planCount = status.PLAN_TO_WATCH || 0;
  const startedCount = Math.max(0, total - planCount);
  const startedPct = Math.round((startedCount / total) * 100);
  const closedTotal = completedCount + droppedCount;
  const finishRatePct = closedTotal > 0 ? Math.round((completedCount / closedTotal) * 100) : 0;

  return (
    <div className={ui.container}>
      <section className={ui.panel} aria-label={t('pages.stats.library.statusDistAria')}>
        <SectionHeading
          title={t('pages.stats.library.statusTitle')}
          meta={t('pages.stats.library.allSeriesMeta')}
        />
        <div className={styles.libraryOverview}>
          <div
            className={styles.donutWrap}
            onMouseMove={handleDonutMove}
            onMouseLeave={() => setHoveredStatus(null)}
          >
            {activeSegment && (
              <div className={styles.donutHoverTip} aria-hidden="true">
                {t('pages.stats.library.donutTitle', {
                  label: activeSegment.label,
                  count: activeSegment.count,
                  pct: Math.round(activeSegment.share),
                })}
              </div>
            )}
            <svg
              viewBox="0 0 160 160"
              className={styles.donut}
              role="img"
              aria-label={segments
                .map((item) =>
                  t('pages.stats.library.donutAriaItem', {
                    label: item.label,
                    count: item.count,
                  }),
                )
                .join('. ')}
            >
              <circle cx="80" cy="80" r="58" className={styles.donutBase} />
              {segments
                .filter((item) => item.share > 0)
                .map((item) => (
                  <circle
                    key={item.key}
                    cx="80"
                    cy="80"
                    r="58"
                    pathLength="100"
                    fill="none"
                    stroke={item.color}
                    strokeWidth={hoveredStatus === item.key ? '19' : '16'}
                    strokeDasharray={`${item.share} ${100 - item.share}`}
                    strokeDashoffset={-item.offset}
                    transform="rotate(-90 80 80)"
                    className={styles.donutSegment}
                    data-dimmed={hoveredStatus && hoveredStatus !== item.key ? 'true' : undefined}
                  >
                    <title>
                      {t('pages.stats.library.donutTitle', {
                        label: item.label,
                        count: item.count,
                        pct: Math.round(item.share),
                      })}
                    </title>
                  </circle>
                ))}
            </svg>
            <div className={styles.donutCenter} aria-hidden="true">
              <strong>{activeSegment ? activeSegment.count : total}</strong>
              <span>{activeSegment ? activeSegment.label : t('pages.stats.library.seriesUnit')}</span>
            </div>
          </div>

          <dl className={styles.statusLegend}>
            {segments.map((item) => (
              <Tooltip
                key={item.key}
                content={t('pages.stats.library.donutTitle', {
                  label: item.label,
                  count: item.count,
                  pct: Math.round(item.share),
                })}
                className={styles.statusTooltip}
              >
                <div
                  className={styles.statusItem}
                  data-status={item.key}
                  data-active={hoveredStatus === item.key ? 'true' : undefined}
                  onMouseEnter={() => setHoveredStatus(item.key)}
                  onMouseLeave={() => setHoveredStatus(null)}
                >
                  <dt>
                    <span aria-hidden="true" />
                    {item.label}
                  </dt>
                  <dd>
                    {item.count}{' '}
                    <small>{Math.round(item.share)}%</small>
                  </dd>
                </div>
              </Tooltip>
            ))}
          </dl>

          <div className={styles.libraryInsight}>
            <span className={ui.scope}>{t('pages.stats.library.startedLabel')}</span>
            <strong>
              {startedPct}
              <small>%</small>
            </strong>
            <span className={ui.scope}>
              {t('pages.stats.library.ofLibraryRatio', {
                started: startedCount,
                total,
              })}
            </span>
            <div className={styles.insightRates}>
              {closedTotal > 0 && (
                <span data-status="COMPLETED">
                  {t('pages.stats.library.finishRateLabel')}: <strong>{finishRatePct}%</strong>
                </span>
              )}
            </div>
            {closedTotal > 0 && (
              <details className={ui.details}>
                <summary>{t('pages.stats.library.moreOnStatuses')}</summary>
                <p>
                  {t('pages.stats.library.finishRateSummary', {
                    completed: completedCount,
                    dropped: droppedCount,
                  })}
                </p>
              </details>
            )}
          </div>
        </div>
      </section>

      <section className={ui.panel} aria-label={t('pages.stats.library.prefsAria')}>
        <SectionHeading
          title={t('pages.stats.library.shelvesTitle')}
          meta={t('pages.stats.library.shelvesMeta')}
        />
        <div className={styles.preferenceGrid}>
          <div className={styles.preferenceGroup}>
            <h4>{t('pages.stats.library.genresWatching')}</h4>
            {watchingGenres.length ? (
              <RankBars items={genreBars(watchingGenres)} />
            ) : (
              <p className={ui.scope}>{t('pages.stats.library.noWatchingSeries')}</p>
            )}
          </div>
          <div className={styles.preferenceGroup}>
            <h4>{t('pages.stats.library.genresSeen')}</h4>
            {seenGenres.length ? (
              <RankBars items={genreBars(seenGenres)} />
            ) : (
              <p className={ui.scope}>{t('pages.stats.library.noSeenGenres')}</p>
            )}
          </div>
          <div className={styles.preferenceGroup}>
            <h4>
              {t('pages.stats.library.formatsWithOrigin', { origin: originScope.toLowerCase() })}
            </h4>
            {types.length ? (
              <RankBars items={types.map((item) => ({ label: item.type, value: item.count }))} />
            ) : (
              <p className={ui.scope}>{t('pages.stats.library.noRecordedViews')}</p>
            )}
          </div>
          <div className={styles.preferenceGroup}>
            <h4>{t('pages.stats.library.decadesTitle')}</h4>
            {decades.length ? (
              <RankBars
                items={decades.map((item) => ({ label: item.decade, value: item.count }))}
              />
            ) : (
              <p className={ui.scope}>{t('pages.stats.library.noReleaseYears')}</p>
            )}
          </div>
        </div>
        <details className={ui.details}>
          <summary>{t('pages.stats.library.whatEachChartIncludes')}</summary>
          <p>{t('pages.stats.library.whatEachChartIncludesDesc')}</p>
        </details>
      </section>

      {stalled.length > 0 && (
        <section aria-label={t('pages.stats.library.stalledAria')}>
          <SectionHeading
            title={t('pages.stats.library.stalledTitle')}
            meta={t('pages.stats.library.stalledMeta')}
          />
          <PosterShelf
            id="stats-stalled"
            label={t('pages.stats.library.stalledShelfLabel')}
            items={stalled}
            badge={(item) =>
              t('pages.stats.library.stalledBadge', { days: item.daysSinceLastWatch })
            }
            meta={(item) =>
              t('pages.stats.library.stalledItemMeta', { count: item.episodesWatched })
            }
          />
        </section>
      )}

      {studios.length > 0 && (
        <section className={ui.panel} aria-label={t('pages.stats.library.studiosAria')}>
          <SectionHeading
            title={t('pages.stats.library.studiosTitle')}
            meta={t('pages.stats.library.studiosMeta', { origin: originScope.toLowerCase() })}
          />
          <div className={styles.studioGrid}>
            <RankBars
              items={studios
                .slice(0, 5)
                .map((item) => ({ label: item.name, value: item.episodes }))}
              unit={t('pages.stats.library.recordsUnit')}
              maxValue={studios[0]?.episodes || 1}
            />
            {studios.length > 5 && (
              <RankBars
                items={studios
                  .slice(5, 10)
                  .map((item) => ({ label: item.name, value: item.episodes }))}
                unit={t('pages.stats.library.recordsUnit')}
                maxValue={studios[0]?.episodes || 1}
              />
            )}
          </div>
        </section>
      )}

      {seasonal?.total > 0 && (
        <section className={ui.panel} aria-label={t('pages.stats.library.seasonalAria')}>
          <SectionHeading
            title={t('pages.stats.library.seasonalTitle')}
            meta={t('pages.stats.library.seasonalMeta', {
              following: seasonal.following,
              total: seasonal.total,
            })}
          />
          <RankBars
            maxValue={seasonal.total}
            numbered={false}
            items={[
              {
                label: t('pages.stats.library.seasonalBarLabel'),
                value: seasonal.following,
                displayValue: `${Math.round(seasonal.percentage)}%`,
              },
            ]}
            unit={t('pages.stats.library.seasonalUnit')}
          />
          {seasonal.followingList?.length > 0 && (
            <div className={styles.seasonalShelf}>
              <PosterShelf
                id="stats-seasonal"
                label={t('pages.stats.library.seasonalShelfLabel')}
                items={seasonal.followingList}
                badge={(item) => t('pages.stats.viewsShort', { count: item.episodesWatched || 0 })}
              />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

StatsLibraryTab.propTypes = { stats: PropTypes.object.isRequired };

export default memo(StatsLibraryTab);
