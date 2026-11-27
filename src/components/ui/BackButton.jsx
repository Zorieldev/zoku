import { useCallback, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeftIcon } from "../icons";
import Tooltip from "./Tooltip";
import { getPreviousAppRoute } from "../../utils/navigationHistory";
import styles from "./BackButton.module.css";

const BackButton = ({ className = "", hasHistoryBack }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const handleBack = useCallback(() => {
    const shouldUseFallback =
      hasHistoryBack === false ||
      location.key === "default" ||
      window.history.length <= 1;

    if (shouldUseFallback) {
      const fallback =
        typeof location.state?.from === "string" && location.state.from !== location.pathname
          ? location.state.from
          : getPreviousAppRoute() || "/library";
      navigate(fallback, { replace: true });
      return;
    }

    navigate(-1);
  }, [hasHistoryBack, location.key, location.pathname, location.state?.from, navigate]);

  useEffect(() => {
    const handleMouseBack = (event) => {
      if (event.button !== 3) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      event.preventDefault();
      handleBack();
    };

    window.addEventListener("mouseup", handleMouseBack, true);
    return () => window.removeEventListener("mouseup", handleMouseBack, true);
  }, [handleBack]);

  return (
    <div className={styles.edgeAnchor}>
      <Tooltip content={t("pages.modals.backAria")} position="left">
        <button
          type="button"
          onClick={handleBack}
          className={`${styles.backButton} ${className}`.trim()}
          aria-label={t("pages.modals.backAria")}
        >
          <ArrowLeftIcon size={16} strokeWidth={2.25} className={styles.icon} />
        </button>
      </Tooltip>
    </div>
  );
};

export default BackButton;
