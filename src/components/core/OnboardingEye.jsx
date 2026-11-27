import { useEffect, useRef } from "react";
import zokuEyeIcon from "../../assets/zoku-eye.png";
import styles from "./OnboardingEye.module.css";

export function OnboardingEye() {
  const wrapRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return undefined;
    }

    const el = wrapRef.current;
    if (!el) return undefined;

    let raf = 0;
    let latestX = 0;
    let latestY = 0;

    const updateGaze = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const x = latestX - (rect.left + rect.width / 2);
      const y = latestY - (rect.top + rect.height / 2);
      const norm = Math.hypot(x, y) + 120;
      const dx = (x / norm) * 10;
      const dy = (y / norm) * 7;
      const rx = -(y / norm) * 8;
      const ry = (x / norm) * 8;
      el.style.setProperty("--eye-dx", `${dx.toFixed(2)}px`);
      el.style.setProperty("--eye-dy", `${dy.toFixed(2)}px`);
      el.style.setProperty("--eye-rx", `${rx.toFixed(2)}deg`);
      el.style.setProperty("--eye-ry", `${ry.toFixed(2)}deg`);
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
      el.style.setProperty("--eye-dx", "0px");
      el.style.setProperty("--eye-dy", "0px");
      el.style.setProperty("--eye-rx", "0deg");
      el.style.setProperty("--eye-ry", "0deg");
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", resetGaze);
    window.addEventListener("blur", resetGaze);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", resetGaze);
      window.removeEventListener("blur", resetGaze);
    };
  }, []);

  return (
    <div ref={wrapRef} className={styles.eyeStage} aria-hidden="true">
      <div className={styles.orbitRing} />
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

export default OnboardingEye;
