import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import styles from "./AnimeDetailsTabs.module.css";
import { ListIcon, StarIcon, FileTextIcon, CompassIcon } from "../../icons";
import Tooltip from "../../ui/Tooltip";

const EPISODES_TAB = "episodes";
const CHARACTERS_TAB = "characters";
const RATINGS_TAB = "ratings";
const INFO_TAB = "info";

function getNextTabIndex(currentIndex, key, tabCount) {
  if (key === "Home") return 0;
  if (key === "End") return tabCount - 1;
  if (key === "ArrowRight") return (currentIndex + 1) % tabCount;
  if (key === "ArrowLeft") return (currentIndex - 1 + tabCount) % tabCount;
  return currentIndex;
}

export function AnimeDetailsTabs(props) {
  return <AnimeDetailsTabContent key={props.animeId} {...props} />;
}

function AnimeDetailsTabContent({
  animeId,
  showRatings,
  showCharacters,
  activeTab: controlledActiveTab,
  onTabChange,
  initialTab = EPISODES_TAB,
  episodesContent,
  charactersContent,
  ratingsContent,
  infoContent,
  navigationTarget,
}) {
  const { t } = useTranslation();
  const isControlled = controlledActiveTab !== undefined;
  const hasInfo = Boolean(infoContent);
  const tabRefs = useRef([]);

  const tabs = useMemo(
    () => [
      {
        id: EPISODES_TAB,
        label: t("pages.animeDetails.episodesTab"),
        panelLabel: t("pages.animeDetails.episodesPanel"),
        icon: <ListIcon size={20} strokeWidth={2} />,
      },
      ...(showRatings
        ? [
            {
              id: RATINGS_TAB,
              label: t("pages.animeDetails.ratingsTab"),
              panelLabel: t("pages.animeDetails.ratingsPanel"),
              icon: <StarIcon size={20} strokeWidth={2} />,
            },
          ]
        : []),
      ...(hasInfo
        ? [
            {
              id: INFO_TAB,
              label: t("pages.animeDetails.infoTab"),
              panelLabel: t("pages.animeDetails.infoPanel"),
              icon: <FileTextIcon size={20} strokeWidth={2} />,
            },
          ]
        : showCharacters
          ? [
              {
                id: CHARACTERS_TAB,
                label: t("pages.animeDetails.charactersTab"),
                panelLabel: t("pages.animeDetails.charactersPanel"),
                icon: <CompassIcon size={20} strokeWidth={2} />,
              },
            ]
          : []),
    ],
    [hasInfo, showCharacters, showRatings, t],
  );
  const [internalActiveTab, setInternalActiveTab] = useState(() =>
    tabs.some((tab) => tab.id === initialTab) ? initialTab : EPISODES_TAB,
  );
  const previousInitialTab = useRef(initialTab);
  const requestedTab = isControlled ? controlledActiveTab : internalActiveTab;
  const activeTab = tabs.some((tab) => tab.id === requestedTab) ? requestedTab : EPISODES_TAB;
  const [visitedTabs, setVisitedTabs] = useState(() => new Set([activeTab]));

  useEffect(() => {
    setVisitedTabs((previous) => {
      if (previous.has(activeTab)) return previous;
      return new Set([...previous, activeTab]);
    });
  }, [activeTab]);

  useEffect(() => {
    if (previousInitialTab.current === initialTab) return;
    previousInitialTab.current = initialTab;
    if (!isControlled) {
      setInternalActiveTab(tabs.some((tab) => tab.id === initialTab) ? initialTab : EPISODES_TAB);
    }
  }, [initialTab, isControlled, tabs]);

  const handleSelectTab = useCallback(
    (tabId) => {
      if (!isControlled) {
        setInternalActiveTab(tabId);
      }
      onTabChange?.(tabId);
    },
    [isControlled, onTabChange],
  );

  useEffect(() => {
    if (requestedTab !== activeTab) {
      handleSelectTab(EPISODES_TAB);
    }
  }, [activeTab, requestedTab, handleSelectTab]);

  const handleTabKeyDown = (event, tabIndex) => {
    const nextIndex = getNextTabIndex(tabIndex, event.key, tabs.length);
    if (nextIndex === tabIndex) return;

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    handleSelectTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const targetNode = navigationTarget?.current ?? navigationTarget;

  const tabList = (
    <div className={styles.tabList} role="tablist" aria-label={t("pages.animeDetails.tabsAria")}>
      {tabs.map((tab, index) => {
        const isActive = activeTab === tab.id;
        const tabId = `anime-details-tab-${animeId}-${tab.id}`;
        const panelId = `anime-details-panel-${animeId}-${tab.id}`;

        return (
          <Tooltip key={tab.id} content={tab.label}>
            <button
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              id={tabId}
              className={styles.tab}
              data-active={isActive || undefined}
              type="button"
              role="tab"
              aria-label={tab.label}
              aria-selected={isActive}
              aria-controls={panelId}
              tabIndex={isActive ? 0 : -1}
              onClick={() => handleSelectTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.icon && <span className={styles.tabIcon}>{tab.icon}</span>}
              <span className={styles.srOnly}>{tab.label}</span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );

  return (
    <section className={styles.tabsSection} aria-label={t("pages.animeDetails.contentAria")}>
      {targetNode ? createPortal(tabList, targetNode) : tabList}

      <div
        id={`anime-details-panel-${animeId}-${EPISODES_TAB}`}
        className={styles.tabPanel}
        role="tabpanel"
        aria-labelledby={`anime-details-tab-${animeId}-${EPISODES_TAB}`}
        hidden={activeTab !== EPISODES_TAB}
        tabIndex={0}
      >
        {(activeTab === EPISODES_TAB || visitedTabs.has(EPISODES_TAB)) && episodesContent}
      </div>

      {showCharacters && !hasInfo && (
        <div
          id={`anime-details-panel-${animeId}-${CHARACTERS_TAB}`}
          className={styles.tabPanel}
          role="tabpanel"
          aria-labelledby={`anime-details-tab-${animeId}-${CHARACTERS_TAB}`}
          aria-label={tabs.find((tab) => tab.id === CHARACTERS_TAB)?.panelLabel}
          hidden={activeTab !== CHARACTERS_TAB}
          tabIndex={0}
        >
          {(activeTab === CHARACTERS_TAB || visitedTabs.has(CHARACTERS_TAB)) && charactersContent}
        </div>
      )}

      {hasInfo && (
        <div
          id={`anime-details-panel-${animeId}-${INFO_TAB}`}
          className={styles.tabPanel}
          role="tabpanel"
          aria-labelledby={`anime-details-tab-${animeId}-${INFO_TAB}`}
          aria-label={tabs.find((tab) => tab.id === INFO_TAB)?.panelLabel}
          hidden={activeTab !== INFO_TAB}
          tabIndex={0}
        >
          {(activeTab === INFO_TAB || visitedTabs.has(INFO_TAB)) && infoContent}
        </div>
      )}

      {showRatings && (
        <div
          id={`anime-details-panel-${animeId}-${RATINGS_TAB}`}
          className={styles.tabPanel}
          role="tabpanel"
          aria-labelledby={`anime-details-tab-${animeId}-${RATINGS_TAB}`}
          aria-label={tabs.find((tab) => tab.id === RATINGS_TAB)?.panelLabel}
          hidden={activeTab !== RATINGS_TAB}
          tabIndex={0}
        >
          {(activeTab === RATINGS_TAB || visitedTabs.has(RATINGS_TAB)) && ratingsContent}
        </div>
      )}
    </section>
  );
}
