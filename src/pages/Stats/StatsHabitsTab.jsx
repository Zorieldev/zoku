import { memo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Tooltip from '../../components/ui/Tooltip';
import { formatHoursMinutes } from '../../utils/stats';
import StatsHeatmap from './StatsHeatmap';
import { ChartColumns, PosterShelf, RankBars, SectionHeading } from './StatsVisuals';
import ui from './StatsVisuals.module.css';
import styles from './StatsHabitsTab.module.css';

function StatsHabitsTab({ stats, activeOrigin = 'all', onOriginChange }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'es-ES';
  const noActivity = !stats.allEvents?.length;
  const filteredEmpty = !noActivity && !stats.events?.length && activeOrigin !== 'all';
  const sessions = stats.sessions || { totalSessions: 0, avgEpisodes: 0, avgDurationMinutes: 0 };
  const bestDay = stats.bestBingeDay;
  const speed = stats.marathonSpeed || { fastest: [], slowest: [] };
  const timeSlots = stats.timeOfDay || [];
  const maxSlotPct = Math.max(0, ...timeSlots.map((slot) => slot.percentage || 0));

  if (noActivity || filteredEmpty) {
    return (
      <div className={ui.container}>
        <div className={ui.empty} role="status">
          <h3>
            {filteredEmpty
              ? t('pages.stats.habits.filteredEmptyTitle')
              : t('pages.stats.habits.emptyTitle')}
          </h3>
          <p>
            {filteredEmpty
              ? t('pages.stats.habits.filteredEmptyDesc')
              : t('pages.stats.habits.emptyDesc')}
          </p>
          {filteredEmpty && (
            <button type="button" className={ui.button} onClick={() => onOriginChange?.('all')}>
              {t('pages.stats.habits.viewAllRecords')}
            </button>
          )}
        </div>
      </div>
    );
  }

  const speedBars = (items) =>
    items.map((item) => ({
      animeId: item.animeId,
      coverImage: item.coverImage,
      userStatus: item.userStatus,
      label: item.title,
      value: item.episodesPerDay,
      displayValue: item.episodesPerDay.toFixed(1),
      meta: t('pages.stats.habits.speedMeta', {
        episodes: item.episodes,
        days: item.daysSpan,
        dayWord: t('pages.stats.habits.day', { count: item.daysSpan }),
      }),
    }));

  return (
    <div className={ui.container}>
      <section aria-label={t('pages.stats.habits.annualMapAria')}>
        <StatsHeatmap heatmap={stats.heatmap} streaks={stats.streaks} />
      </section>

      <section aria-label={t('pages.stats.habits.patternsAria')}>
        <SectionHeading
          title={t('pages.stats.habits.whenYouWatch')}
          meta={t('pages.stats.habits.whenYouWatchMeta')}
        />
        <div className={ui.twoColumns}>
          <div className={ui.panel}>
            <SectionHeading title={t('pages.stats.habits.yourWeek')} />
            <ChartColumns
              label={t('pages.stats.habits.weekChartAria')}
              unit={t('pages.stats.library.recordsUnit')}
              items={(stats.dayOfWeek || []).map((day) => ({
                label: day.name.slice(0, 3),
                fullLabel: day.name,
                value: day.count,
              }))}
            />
          </div>
          <div className={ui.panel}>
            <SectionHeading title={t('pages.stats.habits.yourSchedule')} />
            <div className={styles.timeSlots}>
              {timeSlots.map((slot) => {
                const isPeak = slot.count > 0 && slot.percentage === maxSlotPct;
                const fillPct = slot.percentage > 0 ? Math.max(2, slot.percentage) : 0;
                return (
                  <div key={slot.range} className={styles.timeSlot}>
                    <div className={styles.slotLabel}>
                      <span data-peak={isPeak ? 'true' : undefined}>{slot.label}</span>
                      <span className={ui.scope}>{slot.range}</span>
                    </div>
                    <Tooltip
                      content={t('pages.stats.habits.slotTooltip', {
                        count: slot.count,
                        pct: slot.percentage.toFixed(0),
                      })}
                      className={styles.slotTooltip}
                    >
                      <div
                        className={styles.slotTrack}
                        role="img"
                        aria-label={t('pages.stats.habits.slotAria', {
                          label: slot.label,
                          range: slot.range,
                          count: slot.count,
                          pct: slot.percentage.toFixed(0),
                        })}
                      >
                        <svg className={styles.slotTrackSvg} viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true">
                          <rect
                            x="0"
                            y="0"
                            width={fillPct}
                            height="16"
                            rx="2"
                            className={styles.slotFill}
                            data-peak={isPeak ? 'true' : undefined}
                          />
                        </svg>
                      </div>
                    </Tooltip>
                    <span className={styles.slotValue} data-peak={isPeak ? 'true' : undefined}>
                      {t('pages.stats.habits.slotSummary', {
                        count: slot.count,
                        pct: slot.percentage.toFixed(0),
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className={ui.panel} aria-label={t('pages.stats.habits.sessionsAria')}>
        <SectionHeading
          title={t('pages.stats.habits.typicalSession')}
          meta={t('pages.stats.habits.sessionGapMeta')}
        />
        <dl className={ui.metricStrip}>
          <div>
            <dt>{t('pages.stats.habits.viewsPerSession')}</dt>
            <dd>{sessions.avgEpisodes.toFixed(1)}</dd>
          </div>
          <div>
            <dt>{t('pages.stats.habits.avgDuration')}</dt>
            <dd>{formatHoursMinutes(Math.round(sessions.avgDurationMinutes))}</dd>
          </div>
          <div>
            <dt>{t('pages.stats.habits.recordedSessions')}</dt>
            <dd>{sessions.totalSessions}</dd>
          </div>
        </dl>
        <details className={ui.details}>
          <summary>{t('pages.stats.habits.whatCountsSession')}</summary>
          <p>{t('pages.stats.habits.whatCountsSessionDesc')}</p>
        </details>
      </section>

      {bestDay && (
        <section aria-label={t('pages.stats.habits.bestDayAria')}>
          <SectionHeading
            title={t('pages.stats.habits.bestDayTitle')}
            meta={new Date(bestDay.date).toLocaleDateString(locale, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          >
            <span className={ui.scope}>
              {t('pages.stats.habits.bestDayMeta', {
                episodes: bestDay.episodes,
                time: formatHoursMinutes(bestDay.minutes),
              })}
            </span>
          </SectionHeading>
          {bestDay.series?.length > 0 && (
            <PosterShelf
              id="stats-best-day"
              label={t('pages.stats.habits.bestDayShelfLabel')}
              items={bestDay.series}
              badge={(item) => formatHoursMinutes(Math.round(item.minutes || 0))}
              meta={(item) => t('pages.stats.overview.viewsMeta', { count: item.episodes || 0 })}
            />
          )}
        </section>
      )}

      {(speed.fastest.length > 0 || speed.slowest.length > 0) && (
        <section aria-label={t('pages.stats.habits.paceAria')}>
          <SectionHeading
            title={t('pages.stats.habits.paceTitle')}
            meta={t('pages.stats.habits.paceUnitMeta')}
          />
          <div className={ui.twoColumns}>
            {speed.fastest.length > 0 && (
              <div className={ui.panel}>
                <SectionHeading title={t('pages.stats.habits.fastest')} />
                <RankBars
                  items={speedBars(speed.fastest)}
                  unit={t('pages.stats.habits.perDayUnit')}
                />
              </div>
            )}
            {speed.slowest.length > 0 && (
              <div className={ui.panel}>
                <SectionHeading title={t('pages.stats.habits.slowest')} />
                <RankBars
                  items={speedBars(speed.slowest)}
                  unit={t('pages.stats.habits.perDayUnit')}
                />
              </div>
            )}
          </div>
          <details className={ui.details}>
            <summary>{t('pages.stats.habits.howPaceMeasured')}</summary>
            <p>{t('pages.stats.habits.howPaceMeasuredDesc')}</p>
          </details>
        </section>
      )}
    </div>
  );
}

StatsHabitsTab.propTypes = {
  stats: PropTypes.object.isRequired,
  activeOrigin: PropTypes.string,
  onOriginChange: PropTypes.func,
};

export default memo(StatsHabitsTab);
