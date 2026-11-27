import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import Modal from "./Modal";
import styles from "./SearchApiModal.module.css";

function SearchApiModal({ isOpen, onClose, query, setQuery, results, onSearch, onSelect, isLoading, isSaving = false }) {
  const { t } = useTranslation();
  const selectingRef = useRef(false);

  useEffect(() => {
    if (!isOpen || !isSaving) {
      selectingRef.current = false;
    }
  }, [isOpen, isSaving]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      closeOnBackdrop={!isSaving}
      size="lg"
      title={t("pages.modals.searchApi.title")}
    >
      <div className={styles.apiSearchForm}>
        <input
          type="text"
          className={styles.apiSearchInput}
          aria-label={t("pages.modals.searchApi.inputAria")}
          placeholder={t("pages.modals.searchApi.inputPlaceholder")}
          value={query}
          disabled={isLoading || isSaving}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && onSearch()}
        />
        <button
          type="button"
          className={`${styles.actionBtn} ${styles.primaryBtn} ${styles.apiSearchBtn}`}
          onClick={onSearch}
          disabled={isLoading || isSaving}
        >
          {isSaving ? t("pages.modals.searchApi.linking") : isLoading ? t("pages.modals.searchApi.searching") : t("pages.modals.searchApi.searchBtn")}
        </button>
      </div>

      <div className={styles.apiResultList} role="group" aria-label={t("pages.modals.searchApi.resultsAria")} aria-busy={isLoading || isSaving}>
        {isSaving && <p className={styles.savingStatus} role="status">{t("pages.modals.searchApi.savingStatus")}</p>}
        {results.length === 0 && !isLoading && !isSaving && <p className={styles.emptyApiText}>{t("pages.modals.searchApi.empty")}</p>}
        {results.map((animeResult) => {
          const posterUrl = animeResult.images?.jpg?.small_image_url;
          return (
            <button
              key={animeResult.mal_id}
              type="button"
              className={styles.apiResultItem}
              onClick={() => {
                if (isSaving || selectingRef.current) return;
                selectingRef.current = true;
                Promise.resolve(onSelect?.(animeResult)).finally(() => {
                  selectingRef.current = false;
                });
              }}
              disabled={isSaving}
              aria-label={t("pages.modals.searchApi.linkAria", { title: animeResult.title })}
            >
              {posterUrl ? (
                <img
                  src={posterUrl}
                  className={styles.apiResultThumb}
                  alt={t("pages.modals.searchApi.posterAlt", { title: animeResult.title })}
                />
              ) : (
                <div className={styles.apiResultThumbFallback} aria-hidden="true">—</div>
              )}
              <div className={styles.apiResultInfo}>
                <span className={styles.apiResultTitle}>{animeResult.title}</span>
                <span className={styles.apiResultMeta}>
                  {animeResult.type} · {animeResult.episodes || "?"} EPS · {animeResult.status}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export default SearchApiModal;
