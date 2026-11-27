import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import Tooltip from '../../components/ui/Tooltip';
import TacticalCarousel from '../../components/ui/TacticalCarousel';
import StatsCover from './StatsCover';
import styles from './StatsVisuals.module.css';

export function SectionHeading({ title, meta, tone = 'yellow', children }) {
  return (
    <div className={styles.sectionHeading} data-tone={tone}>
      <div className={styles.headingLabel}>
        <span className={styles.headingTitleRow}>
          <span className={styles.headingWing} aria-hidden="true">[</span>
          <h3>{title}</h3>
          <span className={styles.headingWing} aria-hidden="true">]</span>
        </span>
        {meta && <span className={styles.scopePill}>{meta}</span>}
      </div>
      {children}
    </div>
  );
}

SectionHeading.propTypes = {
  title: PropTypes.string.isRequired,
  meta: PropTypes.node,
  tone: PropTypes.oneOf(['yellow', 'cyan', 'pink', 'green']),
  children: PropTypes.node,
};

export function ChartColumns({
  items,
  label,
  unit,
  color = 'cyan',
  onSelect,
  selectedKey,
}) {
  const { t } = useTranslation();
  const unitLabel = unit ?? t('pages.stats.library.recordsUnit');
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className={styles.columns} role="list" aria-label={label}>
      {items.map((item) => {
        const itemKey = item.key ?? item.label;
        const pct = item.value > 0 ? Math.max(4, (item.value / max) * 100) : 0;
        const isPeak = item.value > 0 && item.value === max;
        const isSelected = selectedKey !== undefined && selectedKey !== null && selectedKey === itemKey;
        const interactive = typeof onSelect === 'function' && item.value > 0;
        const ariaLabel = `${item.fullLabel || item.label}: ${item.value} ${unitLabel}`;
        const inner = (
          <>
            <span className={styles.columnValue} data-peak={isPeak ? 'true' : undefined}>
              {item.value}
            </span>
            <span className={styles.columnTrack} aria-hidden="true">
              <svg
                className={styles.columnTrackSvg}
                viewBox="0 0 24 100"
                preserveAspectRatio="none"
              >
                <rect
                  x="0"
                  y={100 - pct}
                  width="24"
                  height={pct}
                  rx="2"
                  className={styles.columnFill}
                  data-color={color}
                  data-empty={item.value === 0}
                  data-peak={isPeak ? 'true' : undefined}
                  data-active={isSelected ? 'true' : undefined}
                />
              </svg>
            </span>
            <span className={styles.columnLabel}>{item.label}</span>
          </>
        );

        return (
          <div key={itemKey} className={styles.columnTooltip} role="listitem">
            <Tooltip
              content={`${item.fullLabel || item.label}: ${item.value} ${unitLabel}`}
              className={styles.columnHint}
            >
              {interactive ? (
                <button
                  type="button"
                  className={styles.column}
                  data-interactive="true"
                  data-active={isSelected ? 'true' : undefined}
                  aria-pressed={isSelected}
                  onClick={() => onSelect(item)}
                  aria-label={ariaLabel}
                >
                  {inner}
                </button>
              ) : (
                <div
                  className={styles.column}
                  role="img"
                  aria-label={ariaLabel}
                >
                  {inner}
                </div>
              )}
            </Tooltip>
          </div>
        );
      })}
    </div>
  );
}

ChartColumns.propTypes = {
  items: PropTypes.array.isRequired,
  label: PropTypes.string.isRequired,
  unit: PropTypes.string,
  color: PropTypes.string,
  onSelect: PropTypes.func,
  selectedKey: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

export function RankBars({
  items,
  unit,
  color = 'cyan',
  maxValue,
  minScale = 0,
  numbered = true,
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const fromRoute = `${location.pathname}${location.search}`;
  const resolvedUnit = unit ?? t('pages.stats.library.seriesUnit');
  const max = maxValue || Math.max(1, ...items.map((item) => item.value));
  return (
    <div className={styles.rankBars}>
      {items.map((item, idx) => {
        const span = max - minScale;
        const pct =
          item.value > 0 && span > 0
            ? Math.min(100, Math.max(4, Math.round(((item.value - minScale) / span) * 1000) / 10))
            : 0;
        const statusLabel = item.userStatus
          ? t('pages.stats.library.statusSingle.' + item.userStatus)
          : '';
        return (
          <div key={item.label} className={styles.rankRow} data-has-thumb={item.coverImage ? 'true' : undefined}>
            {item.coverImage && (
              <div className={styles.rankThumbWrap} aria-hidden="true">
                <StatsCover
                  src={item.coverImage}
                  imageClassName={styles.rankThumbImg}
                  fallbackClassName={styles.rankThumbFallback}
                />
              </div>
            )}
            <div className={styles.rankContent}>
              <div className={styles.rankLabel}>
                {numbered && (
                  <span className={styles.rankIndex} data-top={idx < 3 ? idx + 1 : undefined} aria-hidden="true">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                )}
                <Tooltip content={item.label} onlyWhenTruncated className={styles.rankLabelTooltip}>
                  {item.animeId != null ? (
                    <Link
                      to={`/anime/${item.animeId}`}
                      state={{ from: fromRoute }}
                      draggable={false}
                      className={styles.rankLink}
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span className={styles.rankText}>{item.label}</span>
                  )}
                </Tooltip>
                <span className={styles.rankValue} data-color={color}>
                  {item.displayValue ?? item.value}
                  {resolvedUnit ? (
                    <>
                      {' '}
                      <small>{resolvedUnit}</small>
                    </>
                  ) : null}
                </span>
              </div>
              <div className={styles.rankTrack} aria-hidden="true">
                <svg
                  className={styles.rankTrackSvg}
                  viewBox="0 0 100 8"
                  preserveAspectRatio="none"
                >
                  <rect
                    x="0"
                    y="0"
                    width={pct}
                    height="8"
                    rx="2"
                    className={styles.rankFill}
                    data-color={color}
                  />
                </svg>
              </div>
              {(item.meta || statusLabel) && (
                <div className={styles.rankMetaRow}>
                  {statusLabel && (
                    <span className={styles.rankStatus} data-status={item.userStatus}>
                      {statusLabel}
                    </span>
                  )}
                  {item.meta && <span className={styles.scope}>{item.meta}</span>}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

RankBars.propTypes = {
  items: PropTypes.array.isRequired,
  unit: PropTypes.string,
  color: PropTypes.string,
  maxValue: PropTypes.number,
  minScale: PropTypes.number,
  numbered: PropTypes.bool,
};

export function PosterShelf({
  id,
  label,
  items,
  badge,
  meta,
  status = 'WATCHING',
  accentColor,
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const fromRoute = `${location.pathname}${location.search}`;
  return (
    <div className={styles.shelf}>
      <TacticalCarousel id={id} ariaLabel={label}>
        {items.map((item) => {
          const badgeText = badge ? badge(item) : '';
          const itemStatus = item.userStatus || status;
          const statusLabel = t('pages.stats.library.statusSingle.' + itemStatus);
          const ariaParts = [t('pages.stats.viewSeriesAria', { title: item.title }), statusLabel];
          if (badgeText) ariaParts.push(badgeText);
          return (
            <Link
              key={item.animeId}
              to={`/anime/${item.animeId}`}
              state={{ from: fromRoute }}
              draggable={false}
              className={styles.posterCard}
              data-status={itemStatus}
              data-accent={accentColor || undefined}
              aria-label={ariaParts.join(', ')}
            >
              <div className={styles.posterFrame}>
                <StatsCover
                  src={item.coverImage}
                  imageClassName={styles.poster}
                  fallbackClassName={styles.posterFallback}
                />
                {badge && <span className={styles.posterBadge}>{badgeText}</span>}
                <span className={styles.posterStatus} data-status={itemStatus}>
                  <span className={styles.posterStatusDot} aria-hidden="true" />
                  {statusLabel}
                </span>
              </div>
              <div className={styles.posterBody}>
                <Tooltip content={item.title} onlyWhenTruncated className={styles.posterTitleHint}>
                  <span className={styles.posterTitle}>{item.title}</span>
                </Tooltip>
                {meta && <span className={styles.posterMeta}>{meta(item)}</span>}
              </div>
            </Link>
          );
        })}
      </TacticalCarousel>
    </div>
  );
}

PosterShelf.propTypes = {
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  items: PropTypes.array.isRequired,
  badge: PropTypes.func,
  meta: PropTypes.func,
  status: PropTypes.string,
  accentColor: PropTypes.string,
};
