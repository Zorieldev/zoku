import { memo } from "react";
import styles from "../../../pages/AnimeDetails.module.css";

export const AnimeFolderNotice = memo(function AnimeFolderNotice({
  libraryNotice,
  onAction,
  actions,
}) {
  if (!libraryNotice) return null;

  const isWarn = libraryNotice.tone === "warn";

  return (
    <div
      className={`${styles.folderNoticeStrip} ${isWarn ? styles.folderNoticeStripWarn : styles.folderNoticeStripInfo}`}
      role="status"
    >
      <div className={styles.noticeLeft}>
        <span className={styles.noticeIcon} aria-hidden="true">
          {isWarn ? "⚠" : "ℹ"}
        </span>
        <span className={styles.noticeText}>{libraryNotice.message}{libraryNotice.description && <span className={styles.noticeDescription}>{libraryNotice.description}</span>}</span>
      </div>
      {Array.isArray(actions) && actions.map((action) => (
        <button key={action.label} ref={action.ref} type="button" className={styles.noticePillBtn} onClick={action.onClick} disabled={action.disabled}>
          {action.label}
        </button>
      ))}
      {!actions && libraryNotice.actionLabel && (
        <button
          type="button"
          className={styles.noticePillBtn}
          onClick={onAction}
        >
          {libraryNotice.actionLabel}
        </button>
      )}
    </div>
  );
});
