import { useTranslation } from "react-i18next";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Tooltip } from "./Tooltip";
import { CloseIcon, DownloadIcon, HelpCircleIcon, SettingsIcon } from "../icons";
import styles from "./ContextualGuide.module.css";

async function openSafeExternalUrl(url) {
  if (!url) return;
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return;
    await openUrl(url);
  } catch (error) {
    console.error("[ContextualGuide] Error abriendo enlace oficial:", error);
  }
}

export function GuideHelpTrigger({ label, isActive = false, onClick, className = "" }) {
  return (
    <Tooltip content={label} position="bottom">
      <button
        type="button"
        className={[styles.helpTrigger, className].filter(Boolean).join(" ")}
        data-active={isActive ? "true" : "false"}
        aria-label={label}
        aria-expanded={isActive}
        onClick={onClick}
      >
        <HelpCircleIcon size={16} />
      </button>
    </Tooltip>
  );
}

export function ContextualGuide({
  kicker,
  title = "",
  items = [],
  links = [],
  action = null,
  onClose = null,
  closeLabel = "",
  className = "",
}) {
  const { t } = useTranslation();
  const hasFooterActions = links.length > 0 || Boolean(action);

  return (
    <section
      className={[styles.guide, className].filter(Boolean).join(" ")}
      aria-label={title || kicker}
    >
      <header className={styles.header}>
        <div className={styles.headerMain}>
          {kicker && <span className={styles.kicker}>{kicker}</span>}
          {title && <strong className={styles.title}>{title}</strong>}
        </div>
        {onClose && (
          <button
            type="button"
            className={styles.iconCloseBtn}
            aria-label={closeLabel || t("guides.common.closeGuide")}
            onClick={onClose}
          >
            <CloseIcon size={14} />
          </button>
        )}
      </header>

      <div className={styles.body}>
        {items.length > 0 && (
          <ul className={styles.steps}>
            {items.map((item, index) => (
              <li key={item.title || index} className={styles.step}>
                <strong className={styles.stepTitle}>{item.title}</strong>
                <span className={styles.stepDetail}>{item.detail}</span>
              </li>
            ))}
          </ul>
        )}

        {hasFooterActions && (
          <div className={styles.actions}>
            {links.map((link) => (
              <button
                key={link.url}
                type="button"
                className={styles.linkBtn}
                onClick={() => void openSafeExternalUrl(link.url)}
              >
                <DownloadIcon size={14} />
                <span>{link.label}</span>
                {link.domain && <span className={styles.domainTag}>{link.domain}</span>}
              </button>
            ))}

            {action && (
              <button
                type="button"
                className={styles.actionBtn}
                onClick={action.onClick}
              >
                <SettingsIcon size={14} />
                <span>{action.label}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default ContextualGuide;
