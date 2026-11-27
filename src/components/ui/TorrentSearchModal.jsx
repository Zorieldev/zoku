import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useStore } from "../../hooks/useStore";
import { extractBaseTitle } from "../../utils/titleIdentity";
import { getAllFansubs, getPrincipalFansub } from "../../utils/torrentConfig";
import { SearchIcon, StarIcon } from "../icons";
import Modal from "./Modal";
import styles from "./TorrentSearchModal.module.css";

function TorrentSearchModal({ isOpen, onClose, animeTitle, malId }) {
  const { t } = useTranslation();
  const { data: storeData } = useStore();
  const navigate = useNavigate();
  const dispatchRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      dispatchRef.current = false;
    }
  }, [isOpen]);

  const principalFansub = getPrincipalFansub(storeData.settings);
  const allFansubs = getAllFansubs(storeData.settings);

  const handleSelectFansub = (fansubName) => {
    if (dispatchRef.current) return;
    dispatchRef.current = true;
    const sourceTitle = animeTitle || "";
    const cleanTitle = extractBaseTitle(sourceTitle) || sourceTitle.trim();
    const query = cleanTitle.trim();
    navigate("/torrents", {
      state: {
        activeTab: fansubName,
        activeQuery: query,
        searchInput: query,
        malId,
        animeTitle,
      },
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title={t("pages.modals.torrentSearch.title")}
      subtitle={animeTitle || undefined}
      truncateSubtitle
    >
      <div className={styles.section}>
        <div className={styles.fansubGrid}>
          {principalFansub && (
            <button
              type="button"
              className={styles.fansubChip}
              data-variant="principal"
              onClick={() => handleSelectFansub(principalFansub)}
              aria-label={`${principalFansub} (${t("pages.torrentDownload.principalTooltip")})`}
            >
              <span className={styles.fansubLead}>
                <span>{principalFansub}</span>
                <span className={styles.principalStar} aria-hidden="true">
                  <StarIcon size={14} />
                </span>
              </span>
            </button>
          )}

          {allFansubs
            .filter((f) => f.name !== principalFansub)
            .map((f) => (
              <button
                key={f.name}
                type="button"
                className={styles.fansubChip}
                onClick={() => handleSelectFansub(f.name)}
              >
                <span>{f.name}</span>
              </button>
            ))}

          <button
            type="button"
            className={styles.fansubChip}
            data-variant="general"
            onClick={() => handleSelectFansub("general")}
          >
            <span className={styles.fansubLead}>
              <SearchIcon size={14} />
              <span>{t("pages.modals.torrentSearch.searchAllNyaa")}</span>
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default TorrentSearchModal;
