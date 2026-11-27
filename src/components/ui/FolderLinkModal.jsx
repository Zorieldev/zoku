import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { FolderIcon } from "../icons";
import Modal from "./Modal";
import styles from "./FolderLinkModal.module.css";

function FolderLinkModal({
  isOpen,
  onClose,
  animeTitle,
  folderSearch,
  searchQuery,
  setFolderSearch,
  onSearchChange,
  filteredFolders,
  folders,
  onLink,
  onSelectFolder,
  isLoading = false,
}) {
  const { t } = useTranslation();
  const linkingRef = useRef(false);

  useEffect(() => {
    if (!isOpen || !isLoading) {
      linkingRef.current = false;
    }
  }, [isOpen, isLoading]);

  const activeSearch = folderSearch ?? searchQuery ?? "";
  const handleSearchChange = setFolderSearch || onSearchChange;
  const activeFolders = filteredFolders ?? folders ?? [];
  const handleSelect = onLink || onSelectFolder;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { if (!isLoading && !linkingRef.current) onClose(); }}
      hideClose={isLoading}
      closeOnBackdrop={!isLoading}
      size="md"
      title={t("pages.modals.folderLink.title")}
      subtitle={animeTitle || undefined}
      truncateSubtitle
    >
      <input
        type="text"
        disabled={isLoading}
        className={styles.folderSearchInput}
        aria-label={t("pages.modals.folderLink.searchAria")}
        placeholder={t("pages.modals.folderLink.searchPlaceholder")}
        value={activeSearch}
        onChange={(event) => handleSearchChange?.(event.target.value)}
      />
      <div className={styles.folderList} role="list">
        {activeFolders.length === 0 && <p className={styles.emptyFolderText}>{t("pages.modals.folderLink.empty")}</p>}
        {activeFolders.map((folder) => (
          <button
            key={folder.key}
            type="button"
            disabled={isLoading}
            className={styles.folderItem}
            onClick={(event) => {
              if (isLoading || linkingRef.current) return;
              linkingRef.current = true;
              Promise.resolve(handleSelect?.(folder.key, event)).finally(() => {
                linkingRef.current = false;
              });
            }}
            aria-label={t("pages.modals.folderLink.linkAria", { name: folder.folderName || folder.key })}
          >
            <span className={styles.folderLead}>
              <FolderIcon size={15} className={styles.folderIcon} />
              <span className={styles.folderName}>{folder.folderName || folder.key}{folder.isRootFile === true ? t("pages.modals.folderLink.rootFiles") : folder.isRootFile === false ? t("pages.modals.folderLink.folder") : ''}</span>
            </span>
            <span className={styles.folderEpCount}>{t("pages.modals.folderLink.fileCount", { count: folder.files?.length || 0 })}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export default FolderLinkModal;
