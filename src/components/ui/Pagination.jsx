import { memo } from "react";
import { Trans, useTranslation } from "react-i18next";
import Tooltip from "./Tooltip";
import styles from "./Pagination.module.css";

function getVisiblePages(currentPage, totalPages, maxButtons = 5) {
  if (totalPages <= maxButtons) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  let start = Math.max(1, currentPage - Math.floor(maxButtons / 2));
  let end = Math.min(totalPages, start + maxButtons - 1);
  if (end - start + 1 < maxButtons) {
    start = Math.max(1, end - maxButtons + 1);
  }
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel,
  ariaLabel,
  compact = false,
}) {
  const { t } = useTranslation();
  if (totalPages <= 1) return null;

  const visiblePages = getVisiblePages(currentPage, totalPages);
  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const resolvedItemLabel = itemLabel ?? t("pages.pagination.defaultItemLabel");
  const resolvedAriaLabel = ariaLabel ?? t("pages.pagination.ariaLabel");
  const prevAria = t("pages.pagination.prevAria");
  const nextAria = t("pages.pagination.nextAria");

  return (
    <nav className={styles.pagination} data-compact={compact || undefined} aria-label={resolvedAriaLabel}>
      <div className={styles.paginationInfo}>
        <Trans
          i18nKey="pages.pagination.summary"
          values={{
            start: startItem,
            end: endItem,
            total: totalItems,
            label: resolvedItemLabel,
          }}
          components={{ highlight: <span className={styles.paginationHighlight} /> }}
        />
      </div>

      <div className={styles.paginationControls}>
        <Tooltip content={prevAria} disabled={currentPage <= 1}>
          <button
            type="button"
            className={styles.paginationNavBtn}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label={prevAria}
          >
            ◀
          </button>
        </Tooltip>

        <div className={styles.paginationPages}>
          {visiblePages.map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              className={[
                styles.paginationPageBtn,
                pageNum === currentPage ? styles.paginationPageBtnActive : "",
              ].filter(Boolean).join(" ")}
              onClick={() => onPageChange(pageNum)}
              aria-current={pageNum === currentPage ? "page" : undefined}
            >
              {pageNum}
            </button>
          ))}
        </div>

        <Tooltip content={nextAria} disabled={currentPage >= totalPages}>
          <button
            type="button"
            className={styles.paginationNavBtn}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            aria-label={nextAria}
          >
            ▶
          </button>
        </Tooltip>
      </div>
    </nav>
  );
}

export default memo(Pagination);
