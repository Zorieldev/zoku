import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Link, useLocation } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import Tooltip from "../../components/ui/Tooltip";
import { CloseIcon } from "../../components/icons";
import { useHorizontalDrag } from "../../hooks/useHorizontalDrag";
import { formatHoursMinutes } from "../../utils/stats";
import styles from "./StatsHeatmap.module.css";

const DAY_LABELS_FALLBACK = ["L", "M", "M", "J", "V", "S", "D"];

function StatsHeatmap({
  heatmap,
  streaks = { current: 0, longest: 0 },
}) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const fromRoute = `${location.pathname}${location.search}`;
  const locale = i18n.language === "en" ? "en-US" : "es-ES";
  const scrollRef = useRef(null);
  useHorizontalDrag(scrollRef);
  const cellRefs = useRef(new Map());
  const [selectedDayKey, setSelectedDayKey] = useState(null);
  const [focusedDayKey, setFocusedDayKey] = useState(null);

  useLayoutEffect(() => {
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return undefined;

    const showRecentMonths = () => {
      scrollContainer.scrollLeft = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    };

    showRecentMonths();
    window.addEventListener("resize", showRecentMonths);
    return () => window.removeEventListener("resize", showRecentMonths);
  }, [heatmap]);

  const { inRangeDays, inRangeIndexMap, selectedDay } = useMemo(() => {
    const days = [];
    const indexMap = new Map();
    let foundSelected = null;
    for (const block of heatmap?.months || []) {
      for (const week of block.weeks || []) {
        for (const d of week) {
          if (!d.blank && d.inRange) {
            indexMap.set(d.key, days.length);
            days.push(d);
            if (selectedDayKey && d.key === selectedDayKey) {
              foundSelected = d;
            }
          }
        }
      }
    }
    return { inRangeDays: days, inRangeIndexMap: indexMap, selectedDay: foundSelected };
  }, [heatmap, selectedDayKey]);

  if (!heatmap || !heatmap.months || heatmap.months.length === 0) {
    return null;
  }

  const activeFocusKey =
    (focusedDayKey && inRangeIndexMap.has(focusedDayKey) && focusedDayKey) ||
    (selectedDayKey && inRangeIndexMap.has(selectedDayKey) && selectedDayKey) ||
    inRangeDays.at(-1)?.key ||
    null;

  const handleCellKeyDown = (event, key) => {
    const currentIdx = inRangeIndexMap.get(key);
    if (currentIdx === undefined) return;
    let delta = 0;
    let nextIdx = null;
    if (event.key === "ArrowRight") delta = 7;
    else if (event.key === "ArrowLeft") delta = -7;
    else if (event.key === "ArrowDown") delta = 1;
    else if (event.key === "ArrowUp") delta = -1;
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = inRangeDays.length - 1;
    else return;

    event.preventDefault();
    if (nextIdx === null) {
      nextIdx = Math.max(0, Math.min(inRangeDays.length - 1, currentIdx + delta));
    }
    const targetDay = inRangeDays[nextIdx];
    if (targetDay) {
      setFocusedDayKey(targetDay.key);
      cellRefs.current.get(targetDay.key)?.focus();
    }
  };

  const dayLetters = t("pages.stats.dayLetters", { returnObjects: true });
  const dayLabels = Array.isArray(dayLetters) ? dayLetters : DAY_LABELS_FALLBACK;

  let annualEvents = 0;
  let hasBothStreakCells = false;
  heatmap.months.forEach((month) => {
    month.weeks.forEach((week) => {
      week.forEach((day) => {
        if (day.inRange) {
          annualEvents += Math.max(0, day.count);
          if (day.streakType === "both") hasBothStreakCells = true;
        }
      });
    });
  });

  const formatFullDate = (date) =>
    date
      ? new Date(date).toLocaleDateString(locale, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "";

  return (
    <div className={styles.heatmapCard} role="region" aria-label={t("pages.stats.heatmap.regionAria")}>
      <div className={styles.heatmapTitleRow}>
        <div className={styles.heatmapTitleGroup}>
          <div className={styles.heatmapTitle}>{t("pages.stats.heatmap.title")}</div>
          <span className={styles.heatmapMeta}>
            <Trans
              i18nKey="pages.stats.heatmap.meta"
              values={{ days: heatmap.totalDays, views: annualEvents }}
              components={{ strong: <strong /> }}
            />
          </span>
        </div>
        <div className={styles.heatmapMetaRow}>
          <span className={styles.streakBadge} data-streak="current">
            {t("pages.stats.habits.currentStreak")}{" "}
            <strong>{t("pages.stats.habits.streakDays", { count: streaks?.current || 0 })}</strong>
          </span>
          <span className={styles.streakBadge} data-streak="longest">
            {t("pages.stats.habits.yourRecord")}{" "}
            <strong>{t("pages.stats.habits.streakDays", { count: streaks?.longest || 0 })}</strong>
          </span>
        </div>
      </div>

      <div className={styles.heatmapScrollWrap} ref={scrollRef}>
        <div className={styles.heatmapBody}>
          <div className={styles.heatmapDayLabels} aria-hidden="true">
            {dayLabels.map((lbl, idx) => (
              <span key={`${lbl}-${idx}`} className={styles.heatmapDayLabel}>
                {lbl}
              </span>
            ))}
          </div>

          <div className={styles.heatmapMonths} role="group" aria-label={t("pages.stats.heatmap.groupAria")}>
            {heatmap.months.map((block) => (
              <div key={block.key} className={styles.heatmapMonth}>
                <div className={styles.heatmapMonthLabel}>{block.label}</div>
                <div className={styles.heatmapCols}>
                  {block.weeks.map((week, weekIdx) => (
                    <div key={weekIdx} className={styles.heatmapCol}>
                      {week.map((day) => {
                        const isHidden = day.blank || day.level === -1;
                        if (isHidden) {
                          return (
                            <div
                              key={day.key}
                              className={`${styles.heatmapCell} ${styles.heatmapCellHidden}`}
                              aria-hidden="true"
                            />
                          );
                        }

                        const streakType = day.streakType || null;
                        const dateFormatted = formatFullDate(day.date);

                        const streakLabel = streakType === "current"
                          ? t("pages.stats.heatmap.streakCurrent")
                          : streakType === "longest"
                          ? t("pages.stats.heatmap.streakLongest")
                          : t("pages.stats.heatmap.streakBoth");

                        const streakShort = streakType === "current"
                          ? t("pages.stats.heatmap.streakCurrentShort")
                          : streakType === "longest"
                          ? t("pages.stats.heatmap.streakLongestShort")
                          : t("pages.stats.heatmap.streakBothShort");

                        const viewsText = t("pages.stats.heatmap.views", { count: day.count });
                        const tooltipHeadline = day.count > 0 && day.minutes > 0
                          ? t("pages.stats.heatmap.cellTooltip", {
                              views: viewsText,
                              time: formatHoursMinutes(Math.round(day.minutes)),
                            })
                          : viewsText;

                        const tooltipNode = (
                          <div className={styles.tooltipContent}>
                            <span className={styles.tooltipCount}>{tooltipHeadline}</span>
                            <span className={styles.tooltipDate}>{dateFormatted}</span>
                            {streakType && (
                              <span className={styles.tooltipStreak} data-streak={streakType}>
                                {streakLabel}
                              </span>
                            )}
                          </div>
                        );

                        const isSelected = selectedDayKey === day.key;

                        return (
                          <Tooltip
                            key={day.key}
                            content={tooltipNode}
                            position="top"
                            disabled={!day.inRange}
                          >
                            <button
                              ref={(el) => {
                                if (el && day.inRange) cellRefs.current.set(day.key, el);
                                else cellRefs.current.delete(day.key);
                              }}
                              type="button"
                              className={styles.heatmapCell}
                              data-level={day.level >= 0 ? day.level : 0}
                              data-streak={streakType || undefined}
                              data-selected={isSelected ? "true" : undefined}
                              aria-pressed={isSelected}
                              tabIndex={day.inRange && day.key === activeFocusKey ? 0 : -1}
                              onFocus={() => day.inRange && setFocusedDayKey(day.key)}
                              onKeyDown={(event) => handleCellKeyDown(event, day.key)}
                              onClick={() => {
                                setFocusedDayKey(day.key);
                                setSelectedDayKey((prev) => (prev === day.key ? null : day.key));
                              }}
                              aria-label={t("pages.stats.heatmap.cellAria", {
                                count: day.count,
                                date: dateFormatted,
                                streak: streakType ? ` (${streakShort})` : "",
                              })}
                            />
                          </Tooltip>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {selectedDay && (
        <div
          className={styles.dayDrillDown}
          role="region"
          aria-label={formatFullDate(selectedDay.date)}
        >
          <div className={styles.dayDrillHeader}>
            <div className={styles.dayDrillTitle}>
              <strong>{formatFullDate(selectedDay.date)}</strong>
              <span>
                {t("pages.stats.heatmap.views", { count: selectedDay.count })}
                {selectedDay.minutes > 0
                  ? ` · ${formatHoursMinutes(Math.round(selectedDay.minutes))}`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              className={styles.dayDrillClose}
              aria-label={t("pages.stats.heatmap.clearSelection")}
              onClick={() => setSelectedDayKey(null)}
            >
              <CloseIcon size={14} aria-hidden="true" />
            </button>
          </div>
          {selectedDay.details?.series?.length > 0 ? (
            <div className={styles.daySeriesList}>
              {selectedDay.details.series.map((s) => {
                const statusKey = s.userStatus || "WATCHING";
                return (
                  <Link
                    key={s.animeId}
                    to={`/anime/${s.animeId}`}
                    state={{ from: fromRoute }}
                    draggable={false}
                    className={styles.daySeriesChip}
                    data-status={statusKey}
                  >
                    <span className={styles.daySeriesTitle}>{s.title}</span>
                    <span className={styles.daySeriesStatus} data-status={statusKey}>
                      {t("pages.stats.library.statusSingle." + statusKey)}
                    </span>
                    <span className={styles.daySeriesMeta}>
                      {t("pages.stats.viewsShort", { count: s.episodes })} ·{" "}
                      {formatHoursMinutes(Math.round(s.minutes))}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className={styles.dayDrillEmpty}>{t("pages.stats.heatmap.selectedDayEmpty")}</p>
          )}
        </div>
      )}

      <div className={styles.heatmapFooter}>
        <div className={styles.heatmapLegend}>
          <span className={styles.heatmapLegendLabel}>{t("pages.stats.heatmap.less")}</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <div key={lvl} className={styles.heatmapLegendCell} data-level={lvl} aria-hidden="true" />
          ))}
          <span className={styles.heatmapLegendLabel}>{t("pages.stats.heatmap.more")}</span>
          <span className={styles.clickHint}>· {t("pages.stats.heatmap.clickHint")}</span>
        </div>

        {(streaks.current > 2 || streaks.longest > 1) && (
          <div className={styles.streakKeyList}>
            {streaks.current > 2 && (
              <span className={styles.streakKeyItem}>
                <span className={styles.streakSwatch} data-streak="current" />
                {t("pages.stats.heatmap.legendCurrent")}
              </span>
            )}
            {streaks.longest > 1 && (
              <span className={styles.streakKeyItem}>
                <span className={styles.streakSwatch} data-streak="longest" />
                {t("pages.stats.heatmap.legendLongest")}
              </span>
            )}
            {hasBothStreakCells && (
              <span className={styles.streakKeyItem}>
                <span className={styles.streakSwatch} data-streak="both" />
                {t("pages.stats.heatmap.legendBoth")}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

StatsHeatmap.propTypes = {
  heatmap: PropTypes.shape({
    months: PropTypes.array,
    totalDays: PropTypes.number,
  }),
  streaks: PropTypes.shape({
    current: PropTypes.number,
    longest: PropTypes.number,
  }),
};

export default memo(StatsHeatmap);
