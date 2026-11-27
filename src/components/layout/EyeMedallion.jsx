import { useEffect, useRef } from "react";
import zokuEyeIcon from "../../assets/zoku-eye-centered.png";
import styles from "./EyeMedallion.module.css";

export function EyeMedallion({ className }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const el = ref.current;
    if (!el) return;

    let raf = 0;
    let latestX = 0;
    let latestY = 0;

    const updateGaze = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const x = latestX - (rect.left + rect.width / 2);
      const y = latestY - (rect.top + rect.height / 2);
      const n = Math.hypot(x, y) + 160;
      const dx = (x / n) * 5;
      const dy = (y / n) * 4;
      el.style.setProperty("--dx", `${dx.toFixed(2)}px`);
      el.style.setProperty("--dy", `${dy.toFixed(2)}px`);
    };

    const handlePointerMove = (event) => {
      latestX = event.clientX;
      latestY = event.clientY;
      if (!raf) {
        raf = window.requestAnimationFrame(updateGaze);
      }
    };

    const resetGaze = () => {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
      el.style.setProperty("--dx", "0px");
      el.style.setProperty("--dy", "0px");
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", resetGaze);
    window.addEventListener("blur", resetGaze);

    return () => {
      if (raf) {
        window.cancelAnimationFrame(raf);
      }
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", resetGaze);
      window.removeEventListener("blur", resetGaze);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={[styles.eye, className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <div className={styles.eyeRing}>
        <div className={styles.eyeLens}>
          <img
            src={zokuEyeIcon}
            alt=""
            draggable={false}
            className={styles.eyeImg}
          />
        </div>
      </div>
    </div>
  );
}

export default EyeMedallion;
