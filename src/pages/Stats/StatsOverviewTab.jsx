import { memo, useId, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Tooltip from '../../components/ui/Tooltip';
import { SortIcon } from '../../components/icons';
import { formatTime24h } from '../../utils/dateFormat';
import {
  buildDrillDownByAnime,
  formatChangePercent,
  formatHoursMinutes,
} from '../../utils/stats';
import { getMonthNames, getRangesRel } from './statsHelpers';
import { PosterShelf, SectionHeading } from './StatsVisuals';
import ui from './StatsVisuals.module.css';
import styles from './StatsOverviewTab.module.css';

const DAY_MS = 24 * 60 * 60 * 1000;

function buildActivity(events, rangeMode, activeRange, calView, calYear, calMonth) {
  const now = new Date();
  const isHourly = rangeMode === 'rel' && activeRange === 'day';
  const isMonthly = rangeMode === 'cal' && calView === 'year';
  const days = { day: 1, week: 7, month: 30, year: 365 }[activeRange] || 7;
  const start =
    rangeMode === 'cal'
      ? new Date(calYear, isMonthly ? 0 : calMonth, 1)
      : new Date(now.getTime() - days * DAY_MS);
  const end =
    rangeMode === 'cal' ? new Date(calYear, isMonthly ? 12 : calMonth + 1, 1) : now;
  const bins = [];

  if (isMonthly) {
    for (let monthIdx = 0; monthIdx < 12; monthIdx += 1) {
      const date = new Date(calYear, monthIdx, 1);
      bins.push({ timestamp: date.getTime(), date, count: 0, minutes: 0, events: [] });
    }
  } else {
    const cursor = new Date(start);
    if (isHourly) cursor.setMinutes(0, 0, 0);
    else cursor.setHours(0, 0, 0, 0);
    while (cursor < end) {
      bins.push({
        timestamp: cursor.getTime(),
        date: new Date(cursor),
        count: 0,
        minutes: 0,
        events: [],
      });
      if (isHourly) cursor.setHours(cursor.getHours() + 1);
      else cursor.setDate(cursor.getDate() + 1);
    }
  }

  const byDate = new Map(bins.map((bin) => [bin.timestamp, bin]));
  events.forEach((event) => {
    const timestamp = event.timestamp ?? new Date(event.date).getTime();
    if (timestamp < start.getTime() || timestamp >= end.getTime()) return;
    const date = new Date(timestamp);
    if (isMonthly) date.setDate(1);
    if (isHourly) date.setMinutes(0, 0, 0);
    else date.setHours(0, 0, 0, 0);
    const bin = byDate.get(date.getTime());
    if (bin) {
      bin.count += 1;
      bin.minutes += event.duration || 0;
      bin.events.push(event);
    }
  });
  return { bins, isHourly, isMonthly };
}

function buildAreaSlices(bins, maxSlices = 28) {
  if (!bins.length) return [];
  const count = Math.min(maxSlices, bins.length);
  const slices = [];
  for (let i = 0; i < count; i += 1) {
    const startIdx = Math.floor((i * bins.length) / count);
    const endIdx = Math.floor(((i + 1) * bins.length) / count);
    const chunk = bins.slice(startIdx, Math.max(startIdx + 1, endIdx));
    slices.push({
      key: chunk[0].timestamp,
      fromDate: chunk[0].date,
      toDate: chunk[chunk.length - 1].date,
      count: chunk.reduce((sum, b) => sum + b.count, 0),
      minutes: chunk.reduce((sum, b) => sum + b.minutes, 0),
    });
  }
  return slices;
}

function StatsOverviewTab({
  stats,
  activeOrigin = 'all',
  onOriginChange,
  rangeMode = 'rel',
  activeRange = 'week',
  calView = 'month',
  calYear = new Date().getFullYear(),
  calMonth = new Date().getMonth(),
  onRangeModeChange,
  onRangeChange,
  onCalViewChange,
  onCalNavigate,
  rangeStats = { hours: 0, minutes: 0, totalMinutes: 0, episodes: 0, series: 0 },
  calDrillDown = null,
}) {
  const { t, i18n } = useTranslation();
  const areaGradId = useId();
  const barGradId = `${areaGradId}-bar`;
  const peakGradId = `${areaGradId}-peak`;
  const locale = i18n.language === 'en' ? 'en-US' : 'es-ES';
  const months = getMonthNames(t);
  const ranges = getRangesRel(t);
  const [shelfSort, setShelfSort] = useState('time');
  const [hoveredBin, setHoveredBin] = useState(null);
  const filterScopeKey = `${activeOrigin}-${rangeMode}-${activeRange}-${calView}-${calYear}-${calMonth}`;
  const [selectedBin, setSelectedBin] = useState({ scope: filterScopeKey, timestamp: null });
  const activeBinTimestamp = selectedBin.scope === filterScopeKey ? selectedBin.timestamp : null;

  const isCalendar = rangeMode === 'cal';
  const rangeLabel = isCalendar
    ? calView === 'month'
      ? `${months[calMonth]} ${calYear}`
      : String(calYear)
    : ranges.find((range) => range.key === activeRange)?.label;

  const { bins, isHourly, isMonthly } = useMemo(
    () => buildActivity(stats.events || [], rangeMode, activeRange, calView, calYear, calMonth),
    [stats.events, rangeMode, activeRange, calView, calYear, calMonth],
  );

  const selectedBinObj = useMemo(
    () => (activeBinTimestamp != null ? bins.find((b) => b.timestamp === activeBinTimestamp) || null : null),
    [bins, activeBinTimestamp],
  );

  const periodAnimeList = useMemo(() => {
    const baseItems = selectedBinObj
      ? buildDrillDownByAnime(selectedBinObj.events)
      : isCalendar
        ? calDrillDown?.hours || []
        : stats.drillDown?.[activeRange] || [];
    const items = [...baseItems];
    if (shelfSort === 'recent') items.sort((a, b) => (b.lastWatched || 0) - (a.lastWatched || 0));
    if (shelfSort === 'name') items.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    return items;
  }, [selectedBinObj, isCalendar, calDrillDown, stats.drillDown, activeRange, shelfSort]);

  const maxCount = Math.max(1, ...bins.map((bin) => bin.count));
  const chartWidth = 720;
  const chartHeight = 140;
  const step = chartWidth / Math.max(1, bins.length);
  const isBarMode = bins.length <= 32;
  const areaSlices = useMemo(() => (isBarMode ? [] : buildAreaSlices(bins)), [isBarMode, bins]);
  const origin = stats.originBreakdown;
  const totalOrigin = origin?.all?.totalMinutes || 0;
  const playerShare = totalOrigin ? (origin.player.totalMinutes / totalOrigin) * 100 : 0;
  const manualShare = totalOrigin ? Math.max(0, 100 - playerShare) : 0;
  const now = new Date();
  const nextDisabled =
    calView === 'year'
      ? calYear >= now.getFullYear()
      : calYear > now.getFullYear() ||
        (calYear === now.getFullYear() && calMonth >= now.getMonth());

  const formatDate = (date, includeYear = false) =>
    date.toLocaleDateString(
      locale,
      includeYear
        ? { day: 'numeric', month: 'short', year: '2-digit' }
        : { day: 'numeric', month: 'short' },
    );

  const formatBin = (bin) => {
    if (isMonthly) {
      return bin.date.toLocaleDateString(locale, { month: 'short' }).replace('.', '').toUpperCase();
    }
    if (isHourly) return `${formatDate(bin.date)} ${formatTime24h(bin.date)}`;
    return formatDate(bin.date, activeRange === 'year' && !isCalendar);
  };

  const axisTicks = useMemo(() => {
    if (!bins.length) return [];
    if (isMonthly) return bins;
    if (bins.length <= 8) return bins;
    const fractions = [0, 0.25, 0.5, 0.75, 1];
    const indices = [...new Set(fractions.map((f) => Math.min(bins.length - 1, Math.round(f * (bins.length - 1)))))];
    return indices.map((idx) => bins[idx]);
  }, [bins, isMonthly]);

  const historyTime = origin?.[activeOrigin]?.totalMinutes ?? stats.lifetime?.totalMinutes ?? 0;
  const historyViews = origin?.[activeOrigin]?.episodes ?? stats.events?.length ?? 0;
  const noOrigin = activeOrigin !== 'all' && !stats.events?.length;

  const polylinePoints = bins
    .map(
      (bin, index) =>
        `${index * step + step / 2},${chartHeight - (bin.count / maxCount) * chartHeight}`,
    )
    .join(' ');
  const firstX = step / 2;
  const lastX = Math.max(firstX, (bins.length - 1) * step + step / 2);
  const areaPoints = bins.length
    ? `${firstX},${chartHeight} ${polylinePoints} ${lastX},${chartHeight}`
    : '';

  const sortOptions = [
    { key: 'time', label: t('pages.stats.overview.sortTime') },
    { key: 'recent', label: t('pages.stats.overview.sortRecent') },
    { key: 'name', label: t('pages.stats.overview.sortName') },
  ];

  return (
    <div className={ui.container}>
      <section className={ui.panel} aria-label={t('pages.stats.overview.periodAria')}>
        <SectionHeading title={t('pages.stats.overview.yourActivity')} meta={rangeLabel}>
          <div
            className={ui.controls}
            role="group"
            aria-label={t('pages.stats.overview.queryModeAria')}
          >
            <button
              type="button"
              className={ui.button}
              aria-pressed={!isCalendar}
              onClick={() => onRangeModeChange?.('rel')}
            >
              {t('pages.stats.overview.recentDays')}
            </button>
            <button
              type="button"
              className={ui.button}
              aria-pressed={isCalendar}
              onClick={() => onRangeModeChange?.('cal')}
            >
              {t('pages.stats.overview.calendar')}
            </button>
          </div>
        </SectionHeading>
        <div className={styles.activityTop}>
          <dl className={ui.metricStrip}>
            <div>
              <dt>{t('pages.stats.overview.recordedTime')}</dt>
              <dd>{formatHoursMinutes(rangeStats.totalMinutes)}</dd>
            </div>
            <div>
              <dt>{t('pages.stats.overview.views')}</dt>
              <dd>{rangeStats.episodes}</dd>
            </div>
            <div>
              <dt>{t('pages.stats.overview.distinctSeries')}</dt>
              <dd>{rangeStats.series}</dd>
            </div>
          </dl>
          {!isCalendar ? (
            <div
              className={ui.controls}
              role="group"
              aria-label={t('pages.stats.overview.dayRangeAria')}
            >
              {ranges.map((range) => (
                <Tooltip key={range.key} content={range.desc}>
                  <button
                    type="button"
                    className={ui.button}
                    aria-pressed={activeRange === range.key}
                    onClick={() => onRangeChange?.(range.key)}
                  >
                    {range.label}
                  </button>
                </Tooltip>
              ))}
            </div>
          ) : (
            <div className={ui.controls} aria-label={t('pages.stats.overview.calNavAria')}>
              <button
                type="button"
                className={ui.button}
                aria-pressed={calView === 'month'}
                onClick={() => onCalViewChange?.('month')}
              >
                {t('pages.stats.overview.month')}
              </button>
              <button
                type="button"
                className={ui.button}
                aria-pressed={calView === 'year'}
                onClick={() => onCalViewChange?.('year')}
              >
                {t('pages.stats.overview.year')}
              </button>
              <button
                type="button"
                className={ui.button}
                aria-label={t('pages.stats.overview.prevPeriodAria')}
                onClick={() => onCalNavigate?.(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                className={ui.button}
                aria-label={t('pages.stats.overview.nextPeriodAria')}
                disabled={nextDisabled}
                onClick={() => onCalNavigate?.(1)}
              >
                ›
              </button>
            </div>
          )}
        </div>

        <figure className={styles.activityChart}>
          <figcaption className={styles.chartCaption}>
            <span>
              {t(
                isHourly
                  ? 'pages.stats.overview.viewsByHour'
                  : isMonthly
                    ? 'pages.stats.overview.viewsByMonth'
                    : 'pages.stats.overview.viewsByDay',
              )}
            </span>
            <span>
              {rangeStats.episodes === 0
                ? t('pages.stats.overview.noActivity')
                : t('pages.stats.overview.maxCount', { count: maxCount })}
            </span>
          </figcaption>

          <div className={styles.chartBody}>
            <div className={styles.chartYAxis} aria-hidden="true">
              <span>{rangeStats.episodes === 0 ? '—' : maxCount}</span>
              <span>{rangeStats.episodes === 0 ? '' : Math.ceil(maxCount / 2)}</span>
              <span>0</span>
            </div>

            <div className={styles.chartStage}>
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight + 8}`}
                preserveAspectRatio="none"
                role="img"
                aria-label={t(
                  isHourly
                    ? 'pages.stats.overview.chartAriaHour'
                    : isMonthly
                      ? 'pages.stats.overview.chartAriaMonth'
                      : 'pages.stats.overview.chartAriaDay',
                  { count: rangeStats.episodes, range: rangeLabel },
                )}
              >
                <defs>
                  <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--cyan)" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--cyan)" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="var(--cyan-dim)" stopOpacity="0.65" />
                  </linearGradient>
                  <linearGradient id={peakGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--cyan-bright)" stopOpacity="1" />
                    <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0.78" />
                  </linearGradient>
                </defs>
                {[0, 0.5, 1].map((line) => (
                  <line
                    key={line}
                    x1="0"
                    x2={chartWidth}
                    y1={line * chartHeight}
                    y2={line * chartHeight}
                    className={styles.gridLine}
                  />
                ))}
                {isBarMode ? (
                  bins.map((bin, index) => {
                    const isPeak = bin.count > 0 && bin.count === maxCount;
                    return (
                      <rect
                        key={bin.timestamp}
                        x={index * step + step * 0.16}
                        y={chartHeight - (bin.count / maxCount) * chartHeight}
                        width={Math.max(1, step * 0.68)}
                        height={(bin.count / maxCount) * chartHeight}
                        rx="2"
                        fill={`url(#${isPeak ? peakGradId : barGradId})`}
                        className={styles.activityBar}
                        data-hovered={hoveredBin === bin.timestamp ? 'true' : undefined}
                        data-selected={activeBinTimestamp === bin.timestamp ? 'true' : undefined}
                        data-peak={isPeak ? 'true' : undefined}
                      >
                        <title>
                          {t('pages.stats.overview.barTitle', {
                            label: formatBin(bin),
                            count: bin.count,
                          })}
                        </title>
                      </rect>
                    );
                  })
                ) : (
                  <>
                    {areaPoints && (
                      <polygon points={areaPoints} fill={`url(#${areaGradId})`} />
                    )}
                    <polyline points={polylinePoints} className={styles.activityLine} />
                  </>
                )}
              </svg>

              {isBarMode ? (
                <div className={styles.chartHitGrid} aria-hidden="false">
                  {bins.map((bin) => {
                    const label = formatBin(bin);
                    const isSelected = activeBinTimestamp === bin.timestamp;
                    return (
                      <Tooltip
                        key={bin.timestamp}
                        content={t('pages.stats.overview.barTooltip', {
                          label,
                          count: bin.count,
                          time: formatHoursMinutes(Math.round(bin.minutes)),
                        })}
                        className={styles.chartHitTooltip}
                      >
                        <button
                          type="button"
                          className={styles.chartHitCol}
                          data-selected={isSelected ? 'true' : undefined}
                          aria-pressed={isSelected}
                          aria-label={t('pages.stats.overview.barTooltip', {
                            label,
                            count: bin.count,
                            time: formatHoursMinutes(Math.round(bin.minutes)),
                          })}
                          onMouseEnter={() => setHoveredBin(bin.timestamp)}
                          onMouseLeave={() => setHoveredBin(null)}
                          onFocus={() => setHoveredBin(bin.timestamp)}
                          onBlur={() => setHoveredBin(null)}
                          onClick={() =>
                            setSelectedBin((prev) => ({
                              scope: filterScopeKey,
                              timestamp:
                                prev.scope === filterScopeKey && prev.timestamp === bin.timestamp
                                  ? null
                                  : bin.timestamp,
                            }))
                          }
                        />
                      </Tooltip>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.chartHitGrid}>
                  {areaSlices.map((slice) => (
                    <Tooltip
                      key={slice.key}
                      content={t('pages.stats.overview.sliceTooltip', {
                        from: formatDate(slice.fromDate),
                        to: formatDate(slice.toDate),
                        count: slice.count,
                        time: formatHoursMinutes(Math.round(slice.minutes)),
                      })}
                      className={styles.chartHitTooltip}
                    >
                      <div
                        className={styles.chartHitSlice}
                        aria-hidden="true"
                      />
                    </Tooltip>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className={styles.chartAxis}>
            {axisTicks.map((tick) => (
              <span key={tick.timestamp}>{formatBin(tick)}</span>
            ))}
          </div>
        </figure>

        <details className={ui.details}>
          <summary>{t('pages.stats.overview.viewChartData')}</summary>
          <div className={styles.dailyData} data-drag-scroll-region>
            {bins.map((bin) => (
              <span key={bin.timestamp}>
                {formatBin(bin)}: <strong>{bin.count}</strong>
              </span>
            ))}
          </div>
        </details>
        {noOrigin && (
          <div className={ui.empty} role="status">
            <p>{t('pages.stats.overview.noOriginRecords')}</p>
            <button type="button" className={ui.button} onClick={() => onOriginChange?.('all')}>
              {t('pages.stats.overview.viewAllRecords')}
            </button>
          </div>
        )}
      </section>

      <section aria-label={t('pages.stats.overview.periodSeriesAria')}>
        <SectionHeading
          title={
            selectedBinObj
              ? `${t('pages.stats.overview.periodSeriesTitle')} · ${formatBin(selectedBinObj)}`
              : t('pages.stats.overview.periodSeriesTitle')
          }
          meta={t('pages.stats.overview.seriesCount', { count: periodAnimeList.length })}
        >
          <div className={ui.controls}>
            {selectedBinObj && (
              <button
                type="button"
                className={ui.button}
                onClick={() => setSelectedBin({ scope: filterScopeKey, timestamp: null })}
              >
                <span aria-hidden="true">←</span> {t('pages.stats.overview.clearBin')}
              </button>
            )}
            <div
              className={styles.sortGroup}
              role="group"
              aria-label={t('pages.stats.overview.sortGroupAria')}
            >
              <span className={styles.sortPrefix} aria-hidden="true">
                <SortIcon size={13} />
                {t('pages.stats.overview.sortLabel')}
              </span>
              {sortOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={ui.button}
                  aria-pressed={shelfSort === option.key}
                  onClick={() => setShelfSort(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </SectionHeading>
        {periodAnimeList.length ? (
          <PosterShelf
            id={`stats-period-${rangeMode}-${rangeLabel}`}
            label={t('pages.stats.overview.periodSeriesAria')}
            items={periodAnimeList}
            badge={(item) =>
              formatHoursMinutes(item.totalMinutes ?? item.hours * 60 + item.remainingMinutes)
            }
            meta={(item) => t('pages.stats.overview.viewsMeta', { count: item.episodes })}
          />
        ) : (
          <div className={ui.empty} role="status">
            <h3>
              {selectedBinObj
                ? t('pages.stats.overview.selectedBinEmpty', { label: formatBin(selectedBinObj) })
                : t('pages.stats.overview.emptyPeriodTitle')}
            </h3>
            <p>{t('pages.stats.overview.emptyPeriodDesc')}</p>
          </div>
        )}
      </section>

      <section
        className={styles.historyGrid}
        aria-label={t('pages.stats.overview.historySectionAria')}
      >
        <div className={ui.panel}>
          <SectionHeading
            title={t('pages.stats.overview.allHistoryTitle')}
            meta={t(`pages.stats.originScopes.${activeOrigin}`)}
          />
          <dl className={ui.metricStrip}>
            <div>
              <dt>{t('pages.stats.overview.recordedTime')}</dt>
              <dd>{formatHoursMinutes(historyTime)}</dd>
            </div>
            <div>
              <dt>{t('pages.stats.overview.views')}</dt>
              <dd>{historyViews}</dd>
            </div>
            <div>
              <dt>{t('pages.stats.overview.activeDays')}</dt>
              <dd>{stats.activeDays || 0}</dd>
            </div>
            <div>
              <dt>{t('pages.stats.overview.currentStreak')}</dt>
              <dd>
                {stats.streaks?.current || 0}{' '}
                <small>{t('pages.stats.overview.daysUnit')}</small>
                <span className={styles.streakRecordInline}>
                  · {t('pages.stats.overview.recordStreak')} {stats.streaks?.longest || 0}
                </span>
              </dd>
            </div>
          </dl>
          <div className={styles.originSection}>
            <span className={ui.scope}>{t('pages.stats.overview.timeOriginMeta')}</span>
            <div className={styles.originTrack} aria-hidden="true">
              <svg className={styles.originTrackSvg} viewBox="0 0 100 8" preserveAspectRatio="none">
                <rect
                  x="0"
                  y="0"
                  width={playerShare}
                  height="8"
                  className={styles.originBarPlayer}
                  data-dimmed={activeOrigin === 'manual' ? 'true' : undefined}
                />
                <rect
                  x={playerShare}
                  y="0"
                  width={manualShare}
                  height="8"
                  className={styles.originBarManual}
                  data-dimmed={activeOrigin === 'player' ? 'true' : undefined}
                />
              </svg>
            </div>
            <div className={styles.originLegend}>
              <Tooltip
                content={t('pages.stats.overview.originTooltip', {
                  origin: t('pages.stats.originScopes.player'),
                  pct: origin?.player?.percentage || 0,
                  time: formatHoursMinutes(origin?.player?.totalMinutes || 0),
                  count: origin?.player?.episodes || 0,
                })}
              >
                <span
                  className={styles.originLegendItem}
                  data-origin="player"
                  data-active={activeOrigin === 'player' ? 'true' : undefined}
                >
                  {t('pages.stats.originScopes.player')}{' '}
                  <strong>{origin?.player?.percentage || 0}%</strong>
                  <small>· {formatHoursMinutes(origin?.player?.totalMinutes || 0)}</small>
                </span>
              </Tooltip>
              <Tooltip
                content={t('pages.stats.overview.originTooltip', {
                  origin: t('pages.stats.originScopes.manual'),
                  pct: origin?.manual?.percentage || 0,
                  time: formatHoursMinutes(origin?.manual?.totalMinutes || 0),
                  count: origin?.manual?.episodes || 0,
                })}
              >
                <span
                  className={styles.originLegendItem}
                  data-origin="manual"
                  data-active={activeOrigin === 'manual' ? 'true' : undefined}
                >
                  {t('pages.stats.originScopes.manual')}{' '}
                  <strong>{origin?.manual?.percentage || 0}%</strong>
                  <small>· {formatHoursMinutes(origin?.manual?.totalMinutes || 0)}</small>
                </span>
              </Tooltip>
            </div>
          </div>
          <details className={ui.details}>
            <summary>{t('pages.stats.overview.howCalculated')}</summary>
            <p>{t('pages.stats.overview.howCalculatedDesc')}</p>
          </details>
        </div>
        <div className={ui.panel}>
          <SectionHeading
            title={t('pages.stats.overview.calendarPaceTitle')}
            meta={t('pages.stats.overview.paceMeta')}
          />
          <div className={styles.comparisons}>
            {['day', 'week', 'month', 'year'].map((key) => {
              const comparison = stats.comparison?.[key];
              if (!comparison) return null;
              const max = Math.max(
                1,
                comparison.current.totalMinutes,
                comparison.previous.totalMinutes,
              );
              const curPct = comparison.current.totalMinutes > 0
                ? Math.max(2, (comparison.current.totalMinutes / max) * 100)
                : 0;
              const prevPct = comparison.previous.totalMinutes > 0
                ? Math.max(2, (comparison.previous.totalMinutes / max) * 100)
                : 0;
              const changeStr = formatChangePercent(comparison.changePercent);
              const trend =
                comparison.changePercent === Infinity
                  ? 'new'
                  : comparison.changePercent > 0
                    ? 'up'
                    : comparison.changePercent < 0
                      ? 'down'
                      : 'flat';

              return (
                <div key={key} className={styles.comparisonBlock}>
                  <div className={styles.comparisonHead}>
                    <span className={styles.comparisonScope}>
                      {comparison.scopeLabel || comparison.currentLabel}
                    </span>
                    <span className={styles.comparisonDelta} data-trend={trend}>
                      {changeStr}
                    </span>
                  </div>
                  <div className={styles.comparisonBars}>
                    <div className={styles.comparisonBarRow}>
                      <span className={styles.comparisonRowLabel}>{comparison.currentLabel}</span>
                      <div className={styles.comparisonTrack} aria-hidden="true">
                        <svg className={styles.comparisonTrackSvg} viewBox="0 0 100 6" preserveAspectRatio="none">
                          <rect x="0" y="0" width={curPct} height="6" rx="2" className={styles.comparisonFill} />
                        </svg>
                      </div>
                      <span className={styles.comparisonValue}>
                        {formatHoursMinutes(comparison.current.totalMinutes)}{' '}
                        <small>· {t('pages.stats.viewsShort', { count: comparison.current.episodes })}</small>
                      </span>
                    </div>
                    <div className={styles.comparisonBarRow}>
                      <span className={styles.comparisonRowLabel} data-previous="true">
                        {comparison.previousLabel}
                      </span>
                      <div className={styles.comparisonTrack} aria-hidden="true">
                        <svg className={styles.comparisonTrackSvg} viewBox="0 0 100 6" preserveAspectRatio="none">
                          <rect
                            x="0"
                            y="0"
                            width={prevPct}
                            height="6"
                            rx="2"
                            className={styles.comparisonFill}
                            data-previous="true"
                          />
                        </svg>
                      </div>
                      <span className={styles.comparisonValue} data-previous="true">
                        {formatHoursMinutes(comparison.previous.totalMinutes)}{' '}
                        <small>· {t('pages.stats.viewsShort', { count: comparison.previous.episodes })}</small>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <details className={ui.details}>
            <summary>{t('pages.stats.overview.aboutComparison')}</summary>
            <p>{t('pages.stats.overview.aboutComparisonDesc')}</p>
          </details>
        </div>
      </section>
    </div>
  );
}

StatsOverviewTab.propTypes = {
  stats: PropTypes.object.isRequired,
  activeOrigin: PropTypes.oneOf(['all', 'player', 'manual']),
  onOriginChange: PropTypes.func,
  rangeMode: PropTypes.oneOf(['rel', 'cal']),
  activeRange: PropTypes.oneOf(['day', 'week', 'month', 'year']),
  calView: PropTypes.oneOf(['month', 'year']),
  calYear: PropTypes.number,
  calMonth: PropTypes.number,
  onRangeModeChange: PropTypes.func,
  onRangeChange: PropTypes.func,
  onCalViewChange: PropTypes.func,
  onCalNavigate: PropTypes.func,
  rangeStats: PropTypes.object,
  calDrillDown: PropTypes.object,
};

export default memo(StatsOverviewTab);
