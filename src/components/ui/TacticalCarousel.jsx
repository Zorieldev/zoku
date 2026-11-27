import { useRef, useCallback, useLayoutEffect, useState, memo } from "react";
import { useTranslation } from "react-i18next";
import PropTypes from "prop-types";
import { useHorizontalDrag } from "../../hooks/useHorizontalDrag";
import styles from "./TacticalCarousel.module.css";

export function TacticalCarousel({
  id,
  children,
  scrollAmount = 560,
  ariaLabel,
  className = "",
}) {
  const { t } = useTranslation();
  const scrollRef = useRef(null);
  useHorizontalDrag(scrollRef, id);
  const [navState, setNavState] = useState({ measured: false, canLeft: true, canRight: true });

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el || el.clientWidth <= 0) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 2;
    const canLeft = hasOverflow && el.scrollLeft > 2;
    const canRight = hasOverflow && el.scrollWidth - el.clientWidth - el.scrollLeft > 2;
    setNavState((prev) =>
      prev.measured && prev.canLeft === canLeft && prev.canRight === canRight
        ? prev
        : { measured: true, canLeft, canRight }
    );
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    let ro = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(updateScrollState);
      ro.observe(el);
    }
    window.addEventListener("resize", updateScrollState);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      ro?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  useLayoutEffect(() => {
    updateScrollState();
  }, [children, updateScrollState]);

  const handleScroll = useCallback(
    (direction) => {
      if (!scrollRef.current) return;
      const targetDelta = direction === "left" ? -scrollAmount : scrollAmount;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      scrollRef.current.scrollBy({
        left: targetDelta,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    },
    [scrollAmount]
  );

  return (
    <div
      className={`${styles.carouselWrap} ${className}`.trim()}
      role="region"
      aria-label={ariaLabel || t("common.carouselLabel")}
    >
      <button
        type="button"
        className={`${styles.navBtn} ${styles.navBtnLeft}`}
        data-hidden={navState.measured && !navState.canLeft ? "true" : undefined}
        onClick={() => handleScroll("left")}
        aria-label={t("common.scrollLeft")}
      >
        ‹
      </button>

      <div className={styles.scrollTrack} ref={scrollRef}>
        {children}
      </div>

      <button
        type="button"
        className={`${styles.navBtn} ${styles.navBtnRight}`}
        data-hidden={navState.measured && !navState.canRight ? "true" : undefined}
        onClick={() => handleScroll("right")}
        aria-label={t("common.scrollRight")}
      >
        ›
      </button>
    </div>
  );
}

TacticalCarousel.propTypes = {
  id: PropTypes.string,
  children: PropTypes.node.isRequired,
  scrollAmount: PropTypes.number,
  ariaLabel: PropTypes.string,
  className: PropTypes.string,
};

export default memo(TacticalCarousel);
