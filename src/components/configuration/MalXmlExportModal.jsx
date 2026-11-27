import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { USER_STATUSES, createEmptyStatusCounts } from '../../constants';
import { buildMalExportPlan, formatLocalYmd, normalizeMalScoreRounding } from '../../utils/malXmlExport';
import { CheckIcon, DownloadIcon, RefreshIcon } from '../icons';
import Modal from '../ui/Modal';
import styles from './MalXmlExportModal.module.css';

const PREVIEW_BATCH_SIZE = 80;

function getDefaultDateRange() {
  const today = new Date();
  const weekAgo = new Date(today);
  weekAgo.setDate(today.getDate() - 7);
  return { from: formatLocalYmd(weekAgo), to: formatLocalYmd(today) };
}

function formatExportTimestamp(iso, language) {
  if (!iso) return '';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'es-AR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatDateSpan(item, t) {
  const hasStart = item.startDate && item.startDate !== '0000-00-00';
  const hasFinish = item.finishDate && item.finishDate !== '0000-00-00';
  if (hasStart && hasFinish) {
    return `${item.startDate} → ${item.finishDate}`;
  }
  if (hasStart) {
    return t('config.data.exportPreviewStartDate', { date: item.startDate });
  }
  if (hasFinish) {
    return t('config.data.exportPreviewFinishDate', { date: item.finishDate });
  }
  return '';
}

function MalXmlExportModal({
  isOpen,
  myAnimes,
  titleLanguage = 'romaji',
  lastExportAt = null,
  lastExportSnapshot = null,
  initialScoreRounding = 'nearest',
  isExporting = false,
  isCheckingMalIds = false,
  malIdCheckFeedback = null,
  savedResult = null,
  exportError = '',
  onRefreshSkippedMalIds,
  onOpenMalImport,
  onOpenAniListImport,
  onExport,
  onClose,
}) {
  const { t, i18n } = useTranslation();
  const [scope, setScope] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [scoreRounding, setScoreRounding] = useState(() => normalizeMalScoreRounding(initialScoreRounding));
  const [activeTab, setActiveTab] = useState('export');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [visibleLimit, setVisibleLimit] = useState(PREVIEW_BATCH_SIZE);
  const wasOpenRef = useRef(false);
  const exportTabRef = useRef(null);
  const skippedTabRef = useRef(null);

  const modalBusy = isExporting || isCheckingMalIds;

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened) return;
    setScope('all');
    setScoreRounding(normalizeMalScoreRounding(initialScoreRounding));
    setActiveTab('export');
    setStatusFilter('ALL');
    setVisibleLimit(PREVIEW_BATCH_SIZE);
  }, [isOpen, initialScoreRounding]);

  useEffect(() => {
    if (!lastExportAt && scope === 'sinceLastExport') {
      setScope('all');
    }
  }, [lastExportAt, scope]);

  const effectiveScope = !lastExportAt && scope === 'sinceLastExport' ? 'all' : scope;

  const plan = useMemo(
    () =>
      buildMalExportPlan(myAnimes, {
        titleLanguage,
        scope: effectiveScope,
        sinceIso: lastExportAt || null,
        lastExportSnapshot,
        dateFrom,
        dateTo,
        scoreRounding,
      }),
    [myAnimes, titleLanguage, effectiveScope, lastExportAt, lastExportSnapshot, dateFrom, dateTo, scoreRounding],
  );

  const statusCounts = useMemo(() => {
    const counts = createEmptyStatusCounts();
    for (const item of plan.items) {
      if (item.userStatus in counts) counts[item.userStatus] += 1;
    }
    return counts;
  }, [plan.items]);

  const effectiveStatusFilter =
    statusFilter !== 'ALL' && statusCounts[statusFilter] > 0 ? statusFilter : 'ALL';

  const filteredItems = useMemo(
    () =>
      effectiveStatusFilter === 'ALL'
        ? plan.items
        : plan.items.filter((item) => item.userStatus === effectiveStatusFilter),
    [plan.items, effectiveStatusFilter],
  );

  const checkableSkipped = useMemo(
    () => plan.skippedItems.filter((item) => item.anilistId),
    [plan.skippedItems],
  );

  const lastExportFormatted = useMemo(
    () => formatExportTimestamp(lastExportAt, i18n.language),
    [lastExportAt, i18n.language],
  );

  const handleScopeChange = (nextScope) => {
    if (modalBusy) return;
    if (nextScope === 'dateRange' && !dateFrom && !dateTo) {
      const defaults = getDefaultDateRange();
      setDateFrom(defaults.from);
      setDateTo(defaults.to);
    }
    setScope(nextScope);
    setStatusFilter('ALL');
    setVisibleLimit(PREVIEW_BATCH_SIZE);
  };

  const handleStatusFilterChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    setVisibleLimit(PREVIEW_BATCH_SIZE);
  };

  const handleTabKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const nextTab = activeTab === 'export' ? 'skipped' : 'export';
    setActiveTab(nextTab);
    if (nextTab === 'export') {
      exportTabRef.current?.focus();
    } else {
      skippedTabRef.current?.focus();
    }
  };

  const visibleItems = filteredItems.slice(0, visibleLimit);
  const canConfirm = !modalBusy && !plan.invalidDateRange && plan.exportedCount > 0;
  const isDoneView = Boolean(savedResult);

  const savedSummaryText = savedResult
    ? (() => {
        const base = t('config.data.exportReadyBase', { count: savedResult.exportedCount });
        return savedResult.skippedCount > 0
          ? t('config.data.exportReadyWithSkippedSummary', {
              exportedText: base,
              skippedText: t('config.data.exportSkippedCount', { count: savedResult.skippedCount }),
            })
          : t('config.data.exportReadySummary', { text: base });
      })()
    : '';

  const footer = isDoneView ? (
    <div className={styles.footerBar}>
      <button
        type="button"
        className={styles.btnPrimary}
        onClick={() => onClose?.()}
      >
        {t('config.data.exportDoneClose')}
      </button>
    </div>
  ) : (
    <div className={styles.footerWrap}>
      {exportError && (
        <p className={styles.modalError} role="alert">
          {exportError}
        </p>
      )}
      <div className={styles.footerBar}>
        <button
          type="button"
          className={styles.btnGhost}
          onClick={() => !modalBusy && onClose?.()}
          disabled={modalBusy}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={() => onExport?.(plan, { scope: effectiveScope, scoreRounding })}
          disabled={!canConfirm}
        >
          <DownloadIcon size={16} aria-hidden="true" />
          <span>
            {isExporting
              ? t('config.data.exportingButton')
              : t('config.data.exportConfirmButton', { count: plan.exportedCount })}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!modalBusy) onClose?.();
      }}
      hideClose={modalBusy}
      closeOnBackdrop={!modalBusy}
      size={isDoneView ? 'md' : 'lg'}
      title={isDoneView ? t('config.data.exportDoneTitle') : t('config.data.exportModalTitle')}
      footer={footer}
    >
      {isDoneView ? (
        <div className={styles.doneContainer}>
          <div className={styles.doneBanner} role="status">
            <span className={styles.doneIcon} aria-hidden="true">
              <CheckIcon size={18} />
            </span>
            <div className={styles.doneInfo}>
              <p className={styles.doneSummary}>{savedSummaryText}</p>
              <p className={styles.donePath}>{savedResult.path}</p>
            </div>
          </div>

          <div className={styles.doneActions}>
            <button
              type="button"
              className={styles.doneCardBtn}
              onClick={() => onOpenMalImport?.()}
            >
              <span className={styles.doneCardTitle}>{t('config.data.exportDoneMalTitle')}</span>
              <span className={styles.doneCardHint}>{t('config.data.exportDoneMalHint')}</span>
            </button>
            <button
              type="button"
              className={styles.doneCardBtn}
              onClick={() => onOpenAniListImport?.()}
            >
              <span className={styles.doneCardTitle}>{t('config.data.exportDoneAniListTitle')}</span>
              <span className={styles.doneCardHint}>{t('config.data.exportDoneAniListHint')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.container}>
        <div className={styles.controlsGrid}>
          <div className={styles.controlBlock}>
            <div className={styles.controlHead}>
              <span className={styles.controlLabel}>{t('config.data.exportScopeLabel')}</span>
              {lastExportFormatted && (
                <span className={styles.controlMeta}>
                  {t('config.data.exportLastExportHint', { date: lastExportFormatted })}
                </span>
              )}
            </div>
            <div className={styles.segmented} role="group" aria-label={t('config.data.exportScopeLabel')}>
              <button
                type="button"
                className={styles.segBtn}
                aria-pressed={effectiveScope === 'all'}
                onClick={() => handleScopeChange('all')}
                disabled={modalBusy}
              >
                {t('config.data.exportScopeAll')}
              </button>
              <button
                type="button"
                className={styles.segBtn}
                aria-pressed={effectiveScope === 'sinceLastExport'}
                onClick={() => handleScopeChange('sinceLastExport')}
                disabled={modalBusy || !lastExportAt}
              >
                {t('config.data.exportScopeSinceLast')}
              </button>
              <button
                type="button"
                className={styles.segBtn}
                aria-pressed={effectiveScope === 'dateRange'}
                onClick={() => handleScopeChange('dateRange')}
                disabled={modalBusy}
              >
                {t('config.data.exportScopeRange')}
              </button>
            </div>

            {effectiveScope === 'dateRange' && (
              <div className={styles.dateRangeRow}>
                <label className={styles.dateField}>
                  <span className={styles.dateLabel}>{t('config.data.exportDateFrom')}</span>
                  <input
                    type="date"
                    className={styles.dateInput}
                    value={dateFrom}
                    onChange={(event) => {
                      setDateFrom(event.target.value);
                      setStatusFilter('ALL');
                      setVisibleLimit(PREVIEW_BATCH_SIZE);
                    }}
                    disabled={modalBusy}
                  />
                </label>
                <label className={styles.dateField}>
                  <span className={styles.dateLabel}>{t('config.data.exportDateTo')}</span>
                  <input
                    type="date"
                    className={styles.dateInput}
                    value={dateTo}
                    onChange={(event) => {
                      setDateTo(event.target.value);
                      setStatusFilter('ALL');
                      setVisibleLimit(PREVIEW_BATCH_SIZE);
                    }}
                    disabled={modalBusy}
                  />
                </label>
              </div>
            )}

            {plan.invalidDateRange && (
              <p className={styles.rangeError} role="alert">
                {t('config.data.exportInvalidRangeError')}
              </p>
            )}
          </div>

          <div className={styles.controlBlock}>
            <div className={styles.controlHead}>
              <span className={styles.controlLabel}>{t('config.data.exportRoundingLabel')}</span>
            </div>
            <div className={styles.segmented} role="group" aria-label={t('config.data.exportRoundingLabel')}>
              <button
                type="button"
                className={styles.segBtn}
                aria-pressed={scoreRounding === 'nearest'}
                onClick={() => !modalBusy && setScoreRounding('nearest')}
                disabled={modalBusy}
              >
                {t('config.data.exportRoundingNearest')}
              </button>
              <button
                type="button"
                className={styles.segBtn}
                aria-pressed={scoreRounding === 'up'}
                onClick={() => !modalBusy && setScoreRounding('up')}
                disabled={modalBusy}
              >
                {t('config.data.exportRoundingUp')}
              </button>
              <button
                type="button"
                className={styles.segBtn}
                aria-pressed={scoreRounding === 'down'}
                onClick={() => !modalBusy && setScoreRounding('down')}
                disabled={modalBusy}
              >
                {t('config.data.exportRoundingDown')}
              </button>
            </div>
          </div>
        </div>

        <section className={styles.previewSection} aria-label={t('config.data.exportPreviewLabel')}>
          <div className={styles.previewTabs} role="tablist">
            <button
              ref={exportTabRef}
              type="button"
              role="tab"
              id="mal-export-tab-export"
              aria-selected={activeTab === 'export'}
              aria-controls="mal-export-panel-export"
              className={styles.tabBtn}
              onClick={() => setActiveTab('export')}
              onKeyDown={handleTabKeyDown}
            >
              <span>{t('config.data.exportTabToExport')}</span>
              <span className={styles.tabCount}>{plan.exportedCount}</span>
            </button>
            <button
              ref={skippedTabRef}
              type="button"
              role="tab"
              id="mal-export-tab-skipped"
              aria-selected={activeTab === 'skipped'}
              aria-controls="mal-export-panel-skipped"
              className={styles.tabBtn}
              onClick={() => setActiveTab('skipped')}
              onKeyDown={handleTabKeyDown}
            >
              <span>{t('config.data.exportTabSkipped')}</span>
              <span className={styles.tabCount} data-warn={plan.skippedCount > 0 ? 'true' : undefined}>
                {plan.skippedCount}
              </span>
            </button>
          </div>

          {activeTab === 'export' && plan.items.length > 0 && (
            <div
              className={styles.statusFilterBar}
              role="group"
              aria-label={t('config.data.exportStatusFilterLabel')}
            >
              <span className={styles.filterPrefix}>{t('config.data.exportStatusViewLabel')}</span>
              <button
                type="button"
                className={styles.filterPill}
                aria-pressed={effectiveStatusFilter === 'ALL'}
                onClick={() => handleStatusFilterChange('ALL')}
              >
                <span>{t('config.data.exportStatusAll')}</span>
                <span className={styles.filterCount}>{plan.items.length}</span>
              </button>
              {USER_STATUSES.filter((status) => statusCounts[status] > 0).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={styles.filterPill}
                  data-status={status}
                  aria-pressed={effectiveStatusFilter === status}
                  onClick={() => handleStatusFilterChange(status)}
                >
                  <span>{t(`config.data.malStatus.${status}`)}</span>
                  <span className={styles.filterCount}>{statusCounts[status]}</span>
                </button>
              ))}
            </div>
          )}

          {activeTab === 'export' ? (
            <div
              id="mal-export-panel-export"
              role="tabpanel"
              aria-labelledby="mal-export-tab-export"
              className={styles.previewBody}
            >
              {plan.invalidDateRange ? (
                <p className={styles.emptyState}>{t('config.data.exportInvalidRangeError')}</p>
              ) : filteredItems.length === 0 ? (
                <p className={styles.emptyState}>
                  {plan.matchedCount === 0 && plan.totalCount > 0
                    ? effectiveScope === 'sinceLastExport'
                      ? t('config.data.exportSinceLastEmptyHint')
                      : t('config.data.exportFilteredEmptyHint')
                    : t('config.data.exportPreviewNoExportableHint')}
                </p>
              ) : (
                <>
                  <ul className={styles.previewList}>
                    {visibleItems.map((item) => {
                      const dateSpan = formatDateSpan(item, t);
                      return (
                        <li key={item.malId} className={styles.previewRow}>
                          <div className={styles.rowTop}>
                            <span className={styles.rowTitle}>{item.title}</span>
                            <span className={styles.statusBadge} data-status={item.userStatus}>
                              {t(`config.data.malStatus.${item.userStatus}`)}
                            </span>
                          </div>
                          <div className={styles.rowDetails}>
                            <span className={styles.detailChip}>
                              {item.totalEpisodes > 0
                                ? t('config.data.exportPreviewEpisodesWithTotal', {
                                    watched: item.watchedEpisodes,
                                    total: item.totalEpisodes,
                                  })
                                : t('config.data.exportPreviewEpisodesOnly', {
                                    watched: item.watchedEpisodes,
                                  })}
                            </span>
                            {item.exportedScore > 0 && (
                              <span className={styles.detailChip} data-accent="score">
                                {item.rawScore !== null && item.rawScore !== item.exportedScore
                                  ? t('config.data.exportPreviewScoreRounded', {
                                      raw: item.rawScore,
                                      score: item.exportedScore,
                                    })
                                  : t('config.data.exportPreviewScoreExact', {
                                      score: item.exportedScore,
                                    })}
                              </span>
                            )}
                            {dateSpan && <span className={styles.detailChip}>{dateSpan}</span>}
                            {item.hasReview && (
                              <span className={styles.detailChip} data-accent="review">
                                {t('config.data.exportPreviewHasReview')}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {filteredItems.length > visibleLimit && (
                    <div className={styles.showAllBar}>
                      <button
                        type="button"
                        className={styles.showAllBtn}
                        onClick={() => setVisibleLimit(filteredItems.length)}
                      >
                        {t('config.data.exportShowAll', { count: filteredItems.length })}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div
              id="mal-export-panel-skipped"
              role="tabpanel"
              aria-labelledby="mal-export-tab-skipped"
              className={styles.previewBody}
            >
              {checkableSkipped.length > 0 && typeof onRefreshSkippedMalIds === 'function' && (
                <div className={styles.skippedActionsBar}>
                  <button
                    type="button"
                    className={styles.checkIdsBtn}
                    onClick={() => onRefreshSkippedMalIds(checkableSkipped)}
                    disabled={modalBusy}
                  >
                    <RefreshIcon
                      size={14}
                      className={isCheckingMalIds ? styles.spin : ''}
                      aria-hidden="true"
                    />
                    <span>
                      {isCheckingMalIds
                        ? t('config.data.exportCheckingIdsButton')
                        : t('config.data.exportCheckIdsButton')}
                    </span>
                  </button>
                </div>
              )}

              {malIdCheckFeedback && (
                <p
                  className={malIdCheckFeedback.tone === 'error' ? styles.checkError : styles.checkNotice}
                  role={malIdCheckFeedback.tone === 'error' ? 'alert' : 'status'}
                >
                  {malIdCheckFeedback.message}
                </p>
              )}

              {plan.skippedItems.length === 0 ? (
                <p className={styles.emptyState}>{t('config.data.exportSkippedEmptyHint')}</p>
              ) : (
                <ul className={styles.previewList}>
                  {plan.skippedItems.map((entry, index) => (
                    <li key={`${entry.entryKey || entry.title}-${index}`} className={styles.previewRow}>
                      <div className={styles.rowTop}>
                        <span className={styles.rowTitle}>{entry.title}</span>
                        <span className={styles.skippedBadge}>
                          {entry.reason === 'unconfirmed_legacy'
                            ? t('config.data.exportSkippedReasonUnconfirmed')
                            : t('config.data.exportSkippedReasonNoMalId')}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
      )}
    </Modal>
  );
}

export default MalXmlExportModal;
