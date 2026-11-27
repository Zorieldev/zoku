import { memo } from "react";
import styles from "./HudHeader.module.css";

function HudHeader({
  title,
  kicker,
  rightSlot,
  meta,
  className = "",
}) {
  const letters = title ? title.split("") : [];

  return (
    <header className={[styles.pageHeader, className].filter(Boolean).join(" ")}>
      <div className={styles.titleUnit}>
        {kicker && <div className={styles.titleKicker}>{kicker}</div>}

        <div className={styles.titleRow}>
          <span className={styles.titleWing} aria-hidden="true">[</span>
          <h1 className={styles.pageTitle} aria-label={title}>
            {letters.map((letter, i) => (
              <span key={`${title}-${i}`} className={styles.titleLetter} aria-hidden="true">
                {letter}
              </span>
            ))}
            <span className={styles.titleGhost} aria-hidden="true">
              {title}
            </span>
          </h1>
          <span className={styles.titleWing} aria-hidden="true">]</span>
        </div>

        {meta && <div className={styles.headerMeta}>{meta}</div>}
      </div>

      {rightSlot && <div className={styles.headerRight}>{rightSlot}</div>}
    </header>
  );
}

export default memo(HudHeader);
