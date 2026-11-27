import { memo, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import PropTypes from "prop-types";
import styles from "./TacticalTabs.module.css";

function TacticalTabs({
  tabs,
  activeTab,
  activeTabId,
  onChange,
  onTabChange,
  ariaLabel,
  role = "tablist",
  tabRole = "tab",
  className = "",
}) {
  const { t } = useTranslation();
  const resolvedAriaLabel = ariaLabel ?? t("pages.modals.tacticalTabsAria");
  const currentActiveId = activeTab ?? activeTabId;
  const handleChange = onChange ?? onTabChange;
  const tabRefs = useRef([]);

  const handleKeyDown = useCallback(
    (event, index) => {
      const count = tabs?.length || 0;
      if (count <= 1) return;

      let nextIndex = null;
      if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % count;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + count) % count;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = count - 1;
      }

      if (nextIndex !== null) {
        event.preventDefault();
        const nextTab = tabs[nextIndex];
        if (nextTab && !nextTab.disabled && typeof handleChange === "function") {
          handleChange(nextTab.id);
          tabRefs.current[nextIndex]?.focus();
        }
      }
    },
    [tabs, handleChange]
  );

  return (
    <div
      className={[styles.matrixRail, className].filter(Boolean).join(" ")}
      role={role}
      aria-label={resolvedAriaLabel}
    >
      {tabs.map((tab, idx) => {
        const isActive = tab.id === currentActiveId;
        const panelId = tab.panelId || `panel-${tab.id}`;
        const tabButtonId = `tactical-tab-${tab.id}`;
        const accessibleLabel =
          tab.ariaLabel ||
          [
            tab.label,
            tab.count !== undefined && tab.count !== null && tab.count !== ""
              ? `${tab.count} elementos`
              : null,
            tab.suffix === "⭐" || tab.badge === "⭐" ? "principal" : null,
          ]
            .filter(Boolean)
            .join(", ");

        return (
          <button
            key={tab.id}
            ref={(el) => (tabRefs.current[idx] = el)}
            type="button"
            role={tabRole}
            id={tabButtonId}
            aria-selected={tabRole === "tab" ? isActive : undefined}
            aria-pressed={tabRole === "button" ? isActive : undefined}
            aria-controls={panelId}
            tabIndex={isActive ? 0 : -1}
            aria-label={accessibleLabel}
            disabled={tab.disabled}
            className={[styles.matrixBtn, isActive && styles.tabActive]
              .filter(Boolean)
              .join(" ")}
            onClick={() => typeof handleChange === "function" && handleChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {tab.icon && (
              <span className={styles.iconBox} aria-hidden="true">
                {tab.icon}
              </span>
            )}
            <span
              className={styles.label}
              aria-hidden={tab.count !== undefined && tab.count !== null && tab.count !== "" ? "true" : "false"}
            >
              {tab.label}
            </span>
            {tab.count !== undefined && tab.count !== null && tab.count !== "" && (
              <span className={styles.countPill} aria-hidden="true">
                {tab.count}
              </span>
            )}
            {(tab.suffix || tab.badge) && (
              <span className={styles.suffix} aria-hidden="true">
                {tab.suffix || tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

TacticalTabs.propTypes = {
  tabs: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      icon: PropTypes.node,
      count: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      suffix: PropTypes.node,
      badge: PropTypes.node,
      panelId: PropTypes.string,
      ariaLabel: PropTypes.string,
      disabled: PropTypes.bool,
    })
  ).isRequired,
  activeTab: PropTypes.string,
  activeTabId: PropTypes.string,
  onChange: PropTypes.func,
  onTabChange: PropTypes.func,
  ariaLabel: PropTypes.string,
  role: PropTypes.string,
  tabRole: PropTypes.string,
  className: PropTypes.string,
};

export { TacticalTabs };
export default memo(TacticalTabs);
