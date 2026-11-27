import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useRatings } from '../../context/RatingContext';
import { useStore } from '../../hooks/useStore';
import { useToast } from '../../hooks/useToast';
import {
  formatAbsoluteNotificationDate,
  formatDelayedEpisodeMessage,
  formatRelativeNotificationTime,
  getNotificationCategory,
  getNotificationPresentation,
  groupNotificationsByTime,
  isVisibleInboxItem,
} from '../../utils/activityEvents';
import { useDragScroll } from '../../hooks/useDragScroll';
import { getPreferredAnimeTitle, normalizeTitleLanguage } from '../../utils/animeEntry';
import { BellIcon, CheckIcon, CloseIcon, FolderIcon, TrashIcon } from '../icons';
import Tooltip from '../ui/Tooltip';
import styles from './ActivityCenter.module.css';

const CATEGORY_TAB_IDS = ['all', 'airing', 'library'];

function ClockAlertIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function AlertTriangleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function sanitizeActivityTitle(rawTitle) {
  if (!rawTitle || typeof rawTitle !== 'string') return '';
  return rawTitle
    .replace(/^["'“”«»\s]+/, '')
    .replace(/["'“”«».\s]+$/, '')
    .trim();
}

function resolveNotificationCopy(item, storedAnime, titleLanguage = 'romaji') {
  const preferredStoredTitle = storedAnime ? getPreferredAnimeTitle(storedAnime, titleLanguage, '') : '';
  let displayTitle = preferredStoredTitle || item.title || i18n.t('pages.notifications.fallbackTitle');
  let displayMessage = item.message || i18n.t('pages.notifications.fallbackMessage');

  if (
    item.type === 'episode_delayed' &&
    Number.isFinite(Number(item.meta?.episode)) &&
    Number.isFinite(Number(item.meta?.newAiringAt))
  ) {
    displayMessage = formatDelayedEpisodeMessage({
      episode: item.meta.episode,
      previousAiringAt: item.meta.previousAiringAt,
      newAiringAt: item.meta.newAiringAt,
    });
  }

  if (item.type === 'episodes_confirmed') {
    const epCount =
      Number(item.meta?.episodes) ||
      Number(String(item.id || '').match(/^news_episodes_[^_]+_(\d+)$/)?.[1]) ||
      Number(String(item.message || '').match(/(\d+)/)?.[1]);
    if (Number.isFinite(epCount) && epCount > 0) {
      displayMessage = i18n.t('pages.notifications.events.episodesConfirmed', { count: epCount });
    }
  }

  if (item.type === 'airing_started') {
    displayMessage = i18n.t('pages.notifications.events.airingStarted');
  }

  if (item.type === 'air_date_confirmed') {
    const airedDate =
      item.meta?.airedDate ||
      String(item.message || '').match(/(\d{1,2}\/\d{1,2}\/\d{4})/)?.[1];
    if (airedDate) {
      displayMessage = i18n.t('pages.notifications.events.airDateConfirmed', { date: airedDate });
    }
  }

  if (item.type === 'auto_completed') {
    const totalEps =
      Number(item.meta?.totalEpisodes) ||
      Number(String(item.message || '').match(/\((\d+)\s*eps?\)/i)?.[1]);
    displayMessage =
      Number.isFinite(totalEps) && totalEps > 0
        ? i18n.t('pages.notifications.events.autoCompletedWithCount', { count: totalEps })
        : i18n.t('pages.notifications.events.autoCompleted');
  }

  if (item.type === 'new_relation') {
    if (item.meta?.relatedTitle) {
      displayTitle = item.meta.relatedTitle;
    } else if (item.message) {
      const match = item.message.match(
        /^(Nueva\s+.+?)(?:\s+anunciada|\s+agregada)?:\s*["'“”«»]?(.+?)["'“”».\s]*$/i,
      );
      if (match) {
        displayTitle = match[2];
      }
    }

    let relType = String(item.meta?.relationType || item.relationType || '').toUpperCase();
    if (!relType && item.id) {
      relType = String(item.id).match(/^news_relation_[^_]+_[^_]+_([A-Z_]+)$/)?.[1] || '';
    }
    if (!relType && item.message) {
      if (/precuela/i.test(item.message)) relType = 'PREQUEL';
      else if (/secuela/i.test(item.message)) relType = 'SEQUEL';
      else if (/spin-?off/i.test(item.message)) relType = 'SPIN_OFF';
      else if (/historia paralela/i.test(item.message)) relType = 'SIDE_STORY';
      else if (/versi[oó]n alternativa/i.test(item.message)) relType = 'ALTERNATIVE';
    }
    if (relType || /agregada al cat[aá]logo|added to catalog/i.test(String(item.message || ''))) {
      const relationLabel = i18n.t(`pages.notifications.relationLabels.${relType || 'DEFAULT'}`, {
        defaultValue: i18n.t('pages.notifications.relationLabels.DEFAULT'),
      });
      displayMessage = i18n.t('pages.notifications.relationAddedMessage', { type: relationLabel });
    }
  }

  if (item.type === 'unlinked_media') {
    const fileCount =
      Number(item.meta?.fileCount) ||
      Number(String(item.message || '').match(/(\d+)/)?.[1]);
    if (Number.isFinite(fileCount) && fileCount > 0) {
      displayMessage = i18n.t('pages.notifications.events.unlinkedMedia', { count: fileCount });
    }
  }

  if (item.type === 'library_unavailable') {
    displayTitle = i18n.t('pages.notifications.events.libraryUnavailableTitle');
    displayMessage = i18n.t('pages.notifications.events.libraryUnavailableMessage');
  }

  if (item.type === 'missing_linked_folder') {
    const folder =
      item.meta?.folderName ||
      String(item.message || '').match(/[«“"]([^»”"]+)[»”"]/)?.[1] ||
      storedAnime?.folderName ||
      item.title;
    if (folder) {
      displayMessage = i18n.t('pages.notifications.events.missingLinkedFolderMessage', { folder });
    }
  }

  displayTitle = sanitizeActivityTitle(displayTitle) || i18n.t('pages.notifications.fallbackTitle');
  return { displayTitle, displayMessage };
}

function ActivityCenterPanel({
  activeTab,
  setActiveTab,
  onlyUnread,
  setOnlyUnread,
  totalCount,
  totalUnread,
  airingCount,
  airingUnreadCount,
  libraryCount,
  libraryUnreadCount,
  filteredItems,
  groupedItems,
  filteredUnreadCount,
  filteredReadCount,
  nowMs,
  busyBulkAction,
  busyItemIds,
  handleMarkVisibleRead,
  handleClearVisibleRead,
  removingIds,
  handleVerifyItem,
  handleDismissItem,
  handleInfoItemClick,
  handleClose,
  titleRef,
  data,
  isClosing,
}) {
  const { t } = useTranslation();
  const scrollRef = useRef(null);
  const tabRefs = useRef({});
  useDragScroll(scrollRef, { direction: 'vertical', id: 'activity-center' });

  const handleTabKeyDown = (event, currentIndex) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % CATEGORY_TAB_IDS.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (currentIndex - 1 + CATEGORY_TAB_IDS.length) % CATEGORY_TAB_IDS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = CATEGORY_TAB_IDS.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTabId = CATEGORY_TAB_IDS[nextIndex];
      setActiveTab(nextTabId);
      tabRefs.current[nextTabId]?.focus();
    }
  };

  const tabMeta = {
    all: { count: totalCount, unread: totalUnread },
    airing: { count: airingCount, unread: airingUnreadCount },
    library: { count: libraryCount, unread: libraryUnreadCount },
  };

  const renderEmptyState = () => {
    if (totalCount === 0) {
      return (
        <div className={styles.emptyBox}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <BellIcon width="24" height="24" strokeWidth={1.7} />
          </span>
          <strong className={styles.emptyTitle}>{t('pages.notifications.emptyAllTitle')}</strong>
          <p className={styles.emptyCopy}>
            {t('pages.notifications.emptyAllCopy')}
          </p>
        </div>
      );
    }

    if (onlyUnread) {
      return (
        <div className={styles.emptyBox}>
          <strong className={styles.emptyTitle}>{t('pages.notifications.emptyUnreadTitle')}</strong>
          <p className={styles.emptyCopy}>{t('pages.notifications.emptyUnreadCopy')}</p>
          <button
            type="button"
            className={styles.emptyActionBtn}
            onClick={() => {
              setOnlyUnread(false);
              requestAnimationFrame(() => titleRef.current?.focus());
            }}
          >
            {t('pages.notifications.viewHistory')}
          </button>
        </div>
      );
    }

    return (
      <div className={styles.emptyBox}>
        <strong className={styles.emptyTitle}>
          {activeTab === 'airing' ? t('pages.notifications.emptyAiringTitle') : t('pages.notifications.emptyLibraryTitle')}
        </strong>
        <p className={styles.emptyCopy}>
          {activeTab === 'airing'
            ? t('pages.notifications.emptyAiringCopy')
            : t('pages.notifications.emptyLibraryCopy')}
        </p>
        <button
          type="button"
          className={styles.emptyActionBtn}
          onClick={() => {
            setActiveTab('all');
            setOnlyUnread(false);
            requestAnimationFrame(() => titleRef.current?.focus());
          }}
        >
          {t('pages.notifications.viewAll')}
        </button>
      </div>
    );
  };

  return (
    <section
      id="activity-center-panel"
      className={[styles.panel, isClosing ? styles.drawerSweepClose : styles.drawerSweepOpen].join(
        ' ',
      )}
      role="dialog"
      aria-labelledby="activity-center-title"
    >
      <header className={styles.panelHeader}>
        <div className={styles.headerTopRow}>
          <div className={styles.headerTitleGroup}>
            <h2
              ref={titleRef}
              id="activity-center-title"
              tabIndex={-1}
              className={styles.panelTitle}
            >
              {t('pages.notifications.title')}
            </h2>
          </div>
          <Tooltip content={t('pages.notifications.closeTitle')}>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => handleClose(true)}
              aria-label={t('pages.notifications.closeAria')}
            >
              <CloseIcon />
            </button>
          </Tooltip>
        </div>

        <div
          className={styles.filterTabs}
          role="tablist"
          aria-label={t('pages.notifications.tabsAria')}
        >
          {CATEGORY_TAB_IDS.map((tabId, index) => {
            const meta = tabMeta[tabId];
            const isSelected = activeTab === tabId;
            return (
              <button
                key={tabId}
                ref={(node) => {
                  tabRefs.current[tabId] = node;
                }}
                type="button"
                role="tab"
                id={`activity-tab-${tabId}`}
                aria-selected={isSelected}
                aria-controls="activity-center-list"
                tabIndex={isSelected ? 0 : -1}
                className={[styles.filterTab, isSelected && styles.filterTabActive]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setActiveTab(tabId)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span>{t(`pages.notifications.tabs.${tabId}`)}</span>
                {meta.unread > 0 && (
                  <span className={styles.tabUnreadDot} aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <div className={styles.toolbarRow}>
          <button
            type="button"
            className={[styles.unreadToggleBtn, onlyUnread && styles.unreadToggleBtnActive]
              .filter(Boolean)
              .join(' ')}
            aria-pressed={onlyUnread}
            onClick={() => setOnlyUnread((prev) => !prev)}
          >
            <span className={styles.unreadToggleDot} aria-hidden="true" />
            <span>{t('pages.notifications.unreadOnly')}</span>
          </button>

          <div className={styles.bulkActions}>
            {filteredUnreadCount > 0 && (
              <button
                type="button"
                className={styles.bulkActionBtn}
                onClick={handleMarkVisibleRead}
                disabled={busyBulkAction}
              >
                {t('pages.notifications.markVisibleRead')}
                <span className={styles.bulkBadge}>[{filteredUnreadCount}]</span>
              </button>
            )}
            {filteredReadCount > 0 && (
              <button
                type="button"
                className={styles.bulkClearBtn}
                onClick={handleClearVisibleRead}
                disabled={busyBulkAction}
              >
                {t('pages.notifications.clearVisibleRead')}
              </button>
            )}
          </div>
        </div>
      </header>

      <div
        id="activity-center-list"
        ref={scrollRef}
        role="tabpanel"
        aria-labelledby={`activity-tab-${activeTab}`}
        className={styles.panelContent}
      >
        {filteredItems.length > 0 ? (
          groupedItems.map((group) => (
            <div key={group.key} className={styles.timeGroup}>
              <div className={styles.timeGroupHeader}>
                <h3 className={styles.timeGroupTitle}>{group.label}</h3>
                <span className={styles.timeGroupCount}>{group.items.length}</span>
              </div>

              <ul className={styles.cardList}>
                {group.items.map((item) => {
                  const storedAnime = item.animeId ? data.myAnimes?.[String(item.animeId)] : null;
                  const coverImage =
                    item.coverImage ||
                    storedAnime?.coverImage ||
                    storedAnime?.images?.jpg?.large_image_url ||
                    storedAnime?.images?.jpg?.small_image_url ||
                    null;

                  const isUnread = !item.readAt;
                  const isRemoving = removingIds.has(item.id);
                  const isBusy = busyItemIds.has(item.id);
                  const { category, tone, chipLabel } = getNotificationPresentation(item);
                  const relativeTime =
                    formatRelativeNotificationTime(item.createdAt, nowMs) || t('pages.notifications.recentFallback');
                  const absoluteDate = formatAbsoluteNotificationDate(item.createdAt);
                  const titleLanguage = normalizeTitleLanguage(data?.settings?.titleLanguage);
                  const { displayTitle, displayMessage } = resolveNotificationCopy(
                    item,
                    storedAnime,
                    titleLanguage,
                  );

                  const renderFallbackIcon = () => {
                    if (tone === 'danger') return <AlertTriangleIcon />;
                    if (category === 'library') return <FolderIcon />;
                    if (item.type === 'episode_delayed') return <ClockAlertIcon />;
                    return <BellIcon width="20" height="20" strokeWidth={1.8} />;
                  };

                  return (
                    <li
                      key={item.id}
                      className={[
                        styles.card,
                        !isUnread && styles.cardRead,
                        isRemoving && styles.cardRemoving,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      data-tone={tone}
                      data-unread={isUnread ? 'true' : 'false'}
                    >
                      {isUnread && <span className={styles.unreadRail} aria-hidden="true" />}

                      <button
                        type="button"
                        className={styles.cardMain}
                        disabled={isRemoving || isBusy}
                        onClick={() => handleInfoItemClick(item)}
                      >
                        <div className={styles.thumbnailContainer} aria-hidden="true">
                          {coverImage ? (
                            <div className={styles.thumbnail}>
                              <img src={coverImage} alt="" loading="lazy" />
                            </div>
                          ) : (
                            <div className={styles.thumbnailIconBox} data-tone={tone}>
                              {renderFallbackIcon()}
                            </div>
                          )}
                        </div>

                        <div className={styles.infoContent}>
                          <div className={styles.cardMetaHeader}>
                            <span className={styles.chip} data-tone={tone}>
                              {chipLabel}
                            </span>
                            <time
                              className={styles.infoTime}
                              dateTime={item.createdAt || undefined}
                              aria-label={absoluteDate || undefined}
                            >
                              {relativeTime}
                            </time>
                          </div>
                          <span className={styles.infoTitle}>
                            {displayTitle}
                          </span>
                          <span className={styles.infoMessage}>
                            {displayMessage}
                          </span>
                        </div>
                      </button>

                      <div className={styles.cardActionsCol}>
                        <Tooltip content={t('pages.notifications.dismissTitle')}>
                          <button
                            type="button"
                            className={styles.infoDeleteBtn}
                            onClick={(e) => handleDismissItem(e, item)}
                            disabled={isRemoving || isBusy}
                            aria-label={t('pages.notifications.dismissAria', { title: displayTitle })}
                          >
                            <TrashIcon />
                          </button>
                        </Tooltip>
                        <Tooltip content={isUnread ? t('pages.notifications.markReadTitle') : t('pages.notifications.alreadyReadTitle')}>
                          <button
                            type="button"
                            className={[styles.verifyBtn, !isUnread && styles.verifyBtnActive]
                              .filter(Boolean)
                              .join(' ')}
                            onClick={(e) => handleVerifyItem(e, item)}
                            disabled={!isUnread || isRemoving || isBusy}
                            aria-label={
                              isUnread
                                ? t('pages.notifications.markReadAria', { title: displayTitle })
                                : t('pages.notifications.alreadyReadAria', { title: displayTitle })
                            }
                          >
                            <CheckIcon />
                          </button>
                        </Tooltip>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        ) : (
          renderEmptyState()
        )}
      </div>
    </section>
  );
}

function ActivityCenter() {
  const { t } = useTranslation();
  const { data } = useStore();
  const { showToast } = useToast();
  const {
    infoItems = [],
    markInboxItemRead,
    markAllInfoRead,
    clearReadInfoItems,
    restoreInboxItems,
    dismissInboxItem,
  } = useRatings();

  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [busyBulkAction, setBusyBulkAction] = useState(false);
  const [busyItemIds, setBusyItemIds] = useState(() => new Set());
  const [removingIds, setRemovingIds] = useState(() => new Set());
  const [dismissedQueue, setDismissedQueue] = useState([]);
  const [isBellRinging, setIsBellRinging] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const centerRef = useRef(null);
  const triggerRef = useRef(null);
  const titleRef = useRef(null);
  const prevTotalUnreadRef = useRef(null);
  const dismissTimersRef = useRef(new Set());
  const pendingUndoItemsRef = useRef(new Map());
  const navigate = useNavigate();

  const isTestEnv =
    import.meta.env?.MODE === 'test' || Boolean(globalThis.process?.env?.NODE_ENV === 'test');
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const closeDelay = isTestEnv || prefersReducedMotion ? 0 : 220;

  // Limpiar temporizadores pendientes al desmontar y confirmar descartes encolados
  useEffect(() => {
    const timers = dismissTimersRef.current;
    const pendingItems = pendingUndoItemsRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
      pendingItems.forEach((_, itemId) => {
        void Promise.resolve()
          .then(() => dismissInboxItem(itemId))
          .catch(() => showToast(t('pages.notifications.errors.dismiss'), 'warn'));
      });
      pendingItems.clear();
    };
  }, [dismissInboxItem, showToast, t]);

  useEffect(() => {
    if (!isOpen || isClosing) return undefined;
    setNowMs(Date.now());
    const interval = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(interval);
  }, [isOpen, isClosing]);

  useEffect(() => {
    if (!isOpen || isClosing) return undefined;
    const frame = requestAnimationFrame(() => {
      titleRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, isClosing]);

  const dismissedIds = useMemo(
    () => new Set(dismissedQueue.map((q) => q.item.id)),
    [dismissedQueue],
  );

  const visibleInfoItems = useMemo(
    () => infoItems.filter((item) => !dismissedIds.has(item.id)),
    [infoItems, dismissedIds],
  );

  const airingItems = useMemo(
    () => visibleInfoItems.filter((item) => getNotificationCategory(item) === 'airing'),
    [visibleInfoItems],
  );

  const libraryItems = useMemo(
    () => visibleInfoItems.filter((item) => getNotificationCategory(item) === 'library'),
    [visibleInfoItems],
  );

  const totalUnread = useMemo(
    () => visibleInfoItems.filter((item) => !item.readAt).length,
    [visibleInfoItems],
  );

  const airingUnreadCount = useMemo(
    () => airingItems.filter((item) => !item.readAt).length,
    [airingItems],
  );

  const libraryUnreadCount = useMemo(
    () => libraryItems.filter((item) => !item.readAt).length,
    [libraryItems],
  );

  const categoryItems = useMemo(() => {
    if (activeTab === 'airing') return airingItems;
    if (activeTab === 'library') return libraryItems;
    return visibleInfoItems;
  }, [activeTab, airingItems, libraryItems, visibleInfoItems]);

  const filteredItems = useMemo(
    () => (onlyUnread ? categoryItems.filter((item) => !item.readAt) : categoryItems),
    [categoryItems, onlyUnread],
  );

  const groupedItems = useMemo(
    () => groupNotificationsByTime(filteredItems, nowMs),
    [filteredItems, nowMs],
  );

  const filteredUnreadIds = useMemo(
    () => filteredItems.filter((item) => !item.readAt).map((item) => item.id),
    [filteredItems],
  );

  const filteredReadIds = useMemo(
    () => categoryItems.filter((item) => Boolean(item.readAt)).map((item) => item.id),
    [categoryItems],
  );

  useEffect(() => {
    if (prevTotalUnreadRef.current !== null && totalUnread > prevTotalUnreadRef.current) {
      setIsBellRinging(true);
      const timer = setTimeout(() => {
        setIsBellRinging(false);
      }, 900);
      prevTotalUnreadRef.current = totalUnread;
      return () => clearTimeout(timer);
    }
    prevTotalUnreadRef.current = totalUnread;
  }, [totalUnread]);

  const handleClose = useCallback(
    (restoreFocus = false) => {
      if (!isOpen || isClosing) return;
      const finishClose = () => {
        setIsOpen(false);
        setIsClosing(false);
        if (restoreFocus) {
          requestAnimationFrame(() => triggerRef.current?.focus());
        }
      };

      if (closeDelay === 0) {
        finishClose();
      } else {
        setIsClosing(true);
        const timer = setTimeout(() => {
          dismissTimersRef.current.delete(timer);
          finishClose();
        }, closeDelay);
        dismissTimersRef.current.add(timer);
      }
    },
    [closeDelay, isClosing, isOpen],
  );

  const handleToggle = () => {
    if (isOpen) {
      handleClose(true);
    } else {
      setIsOpen(true);
      setIsClosing(false);
    }
  };

  useEffect(() => {
    if (!isOpen || isClosing) return undefined;

    const handlePointerDown = (event) => {
      if (!centerRef.current?.contains(event.target)) {
        handleClose(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose(true);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isClosing, handleClose]);

  const handleMarkVisibleRead = async () => {
    if (busyBulkAction || filteredUnreadIds.length === 0) return;
    setBusyBulkAction(true);
    try {
      if (typeof markAllInfoRead === 'function') {
        await markAllInfoRead(activeTab === 'all' && !onlyUnread ? null : filteredUnreadIds);
      }
      requestAnimationFrame(() => titleRef.current?.focus());
    } catch {
      showToast(t('pages.notifications.errors.markVisibleRead'), 'warn');
    } finally {
      setBusyBulkAction(false);
    }
  };

  const handleUndoBulkClear = async (toRestore) => {
    if (!Array.isArray(toRestore) || toRestore.length === 0) return;
    try {
      if (typeof restoreInboxItems === 'function') {
        await restoreInboxItems(toRestore);
      }
    } catch {
      showToast(t('pages.notifications.errors.restore'), 'warn');
    }
  };

  const handleClearVisibleRead = async () => {
    if (busyBulkAction || filteredReadIds.length === 0) return;
    setBusyBulkAction(true);
    try {
      if (typeof clearReadInfoItems === 'function') {
        const cleared = await clearReadInfoItems(activeTab === 'all' ? null : filteredReadIds);
        if (Array.isArray(cleared) && cleared.length > 0 && !isTestEnv) {
          showToast(
            t('pages.notifications.undoCleared', { count: cleared.length }),
            'info',
            4000,
            {
              kicker: t('pages.notifications.title'),
              action: {
                label: t('pages.notifications.undoBtn'),
                onClick: () => handleUndoBulkClear(cleared),
              },
            },
          );
        }
      }
      requestAnimationFrame(() => titleRef.current?.focus());
    } catch {
      showToast(t('pages.notifications.errors.clearVisibleRead'), 'warn');
    } finally {
      setBusyBulkAction(false);
    }
  };

  const handleInfoItemClick = async (item) => {
    if (!item?.id || removingIds.has(item.id) || busyItemIds.has(item.id)) return;
    if (!isVisibleInboxItem(item, data.folderPath)) return;
    if (!item.readAt) {
      setBusyItemIds((prev) => new Set(prev).add(item.id));
      try {
        const marked = await markInboxItemRead(item.id);
        if (marked === false) return;
      } catch {
        showToast(t('pages.notifications.errors.open'), 'warn');
        return;
      } finally {
        setBusyItemIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      }
    }
    handleClose(false);

    if (item.type === 'new_relation' && item.relatedAnimeId) {
      navigate(`/anime/${item.relatedAnimeId}`);
    } else if (item.type === 'library_unavailable') {
      navigate('/library');
    } else if (item.type === 'unlinked_media') {
      navigate('/library?view=local');
    } else if (item.animeId) {
      navigate(`/anime/${item.animeId}`);
    }
  };

  const handleVerifyItem = async (e, item) => {
    e.stopPropagation();
    if (!item?.id || item.readAt || removingIds.has(item.id) || busyItemIds.has(item.id)) return;
    setBusyItemIds((prev) => new Set(prev).add(item.id));
    try {
      await markInboxItemRead(item.id);
    } catch {
      showToast(t('pages.notifications.errors.markRead'), 'warn');
    } finally {
      setBusyItemIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const executeDismissal = async (item) => {
    pendingUndoItemsRef.current.delete(item.id);
    try {
      await dismissInboxItem(item.id);
    } catch {
      showToast(t('pages.notifications.errors.dismiss'), 'warn');
    } finally {
      setDismissedQueue((prev) => prev.filter((q) => q.item.id !== item.id));
    }
  };

  const handleUndoSingle = (item) => {
    pendingUndoItemsRef.current.delete(item.id);
    setDismissedQueue((prev) => prev.filter((q) => q.item.id !== item.id));
  };

  const handleDismissItem = (e, item) => {
    e.stopPropagation();
    if (!item?.id || removingIds.has(item.id) || busyItemIds.has(item.id)) return;

    setRemovingIds((prev) => new Set(prev).add(item.id));

    const animDelay = isTestEnv || prefersReducedMotion ? 0 : 260;
    const undoDelay = isTestEnv ? 0 : 4000;

    const timer = setTimeout(() => {
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });

      if (undoDelay === 0) {
        void executeDismissal(item);
      } else {
        pendingUndoItemsRef.current.set(item.id, item);
        setDismissedQueue((prev) => [...prev, { item, timestamp: Date.now() }]);
        showToast(
          t('pages.notifications.undoDismissed'),
          'info',
          undoDelay,
          {
            kicker: t('pages.notifications.title'),
            onDismiss: (reason) => {
              if (reason === 'action') return;
              if (pendingUndoItemsRef.current.has(item.id)) {
                void executeDismissal(item);
              }
            },
            action: {
              label: t('pages.notifications.undoBtn'),
              onClick: () => handleUndoSingle(item),
            },
          },
        );
      }
      dismissTimersRef.current.delete(timer);
    }, animDelay);

    dismissTimersRef.current.add(timer);
  };

  const shouldRenderPanel = isOpen || isClosing;

  return (
    <div ref={centerRef} className={styles.center}>
      <button
        ref={triggerRef}
        type="button"
        className={[styles.trigger, isOpen && !isClosing && styles.triggerOpen]
          .filter(Boolean)
          .join(' ')}
        aria-label={
          totalUnread > 0
            ? t('pages.notifications.openUnreadAria', { count: totalUnread })
            : t('pages.notifications.openAria')
        }
        aria-expanded={isOpen && !isClosing}
        aria-controls="activity-center-panel"
        onClick={handleToggle}
      >
        <span
          className={[styles.avatarBox, isBellRinging && styles.bellRinging]
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
        >
          <span
            className={[styles.sonarRing, isBellRinging && styles.sonarActive]
              .filter(Boolean)
              .join(' ')}
          />
          <BellIcon size={23} strokeWidth={1.85} />
        </span>
        {totalUnread > 0 && (
          <span
            className={[styles.badge, isBellRinging && styles.badgePop].filter(Boolean).join(' ')}
          >
            {totalUnread > 9 ? '9+' : totalUnread}
          </span>
        )}
      </button>

      {shouldRenderPanel && (
        <div
          className={[styles.backdrop, isClosing && styles.backdropClosing]
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
          onClick={() => handleClose(true)}
        />
      )}

      {shouldRenderPanel && (
        <div className={styles.panelWrapper}>
          <ActivityCenterPanel
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onlyUnread={onlyUnread}
            setOnlyUnread={setOnlyUnread}
            totalCount={visibleInfoItems.length}
            totalUnread={totalUnread}
            airingCount={airingItems.length}
            airingUnreadCount={airingUnreadCount}
            libraryCount={libraryItems.length}
            libraryUnreadCount={libraryUnreadCount}
            filteredItems={filteredItems}
            groupedItems={groupedItems}
            filteredUnreadCount={filteredUnreadIds.length}
            filteredReadCount={filteredReadIds.length}
            nowMs={nowMs}
            busyBulkAction={busyBulkAction}
            busyItemIds={busyItemIds}
            handleMarkVisibleRead={handleMarkVisibleRead}
            handleClearVisibleRead={handleClearVisibleRead}
            removingIds={removingIds}
            handleVerifyItem={handleVerifyItem}
            handleDismissItem={handleDismissItem}
            handleInfoItemClick={handleInfoItemClick}
            handleClose={handleClose}
            titleRef={titleRef}
            data={data}
            isClosing={isClosing}
          />
        </div>
      )}

    </div>
  );
}

export default memo(ActivityCenter);
