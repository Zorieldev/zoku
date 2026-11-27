import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useStore } from "../../hooks/useStore";
import { useToast } from "../../hooks/useToast";
import { deriveTorrentLinkFields, applyTorrentLinkFields } from "../../utils/torrentLinking";
import { getPrincipalFansub, getAllFansubs } from "../../utils/torrentConfig";
import Modal from "./Modal";
import { Tooltip } from "./Tooltip";
import { DownloadIcon, AlertCircleIcon, MagnetIcon, StarIcon } from "../icons";
import styles from "./TorrentDownloadModal.module.css";

const RESOLUTION_ORDER = {
  "2160p": 5,
  "1080p": 4,
  "720p": 3,
  "480p": 2,
  "360p": 1,
  Unknown: 0,
};

function parseItemTimestamp(dateValue) {
  if (!dateValue) return 0;
  const parsed = Date.parse(dateValue);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortItems(items) {
  return [...items].sort((a, b) => {
    const resA = RESOLUTION_ORDER[a.resolution] ?? 0;
    const resB = RESOLUTION_ORDER[b.resolution] ?? 0;
    if (resA !== resB) return resB - resA;

    const aliveA = (a.seeders ?? 0) > 0 ? 1 : 0;
    const aliveB = (b.seeders ?? 0) > 0 ? 1 : 0;
    if (aliveA !== aliveB) return aliveB - aliveA;

    const hevcA = Boolean(a.is_hevc);
    const hevcB = Boolean(b.is_hevc);
    if (hevcA !== hevcB) return hevcA ? -1 : 1;

    const timeA = parseItemTimestamp(a.date);
    const timeB = parseItemTimestamp(b.date);
    if (timeA !== timeB) return timeB - timeA;

    return (b.seeders ?? 0) - (a.seeders ?? 0);
  });
}

function formatTorrentAge(dateValue, t, locale) {
  const timestamp = parseItemTimestamp(dateValue);
  if (!timestamp) return null;

  const diffMs = Math.max(0, Date.now() - timestamp);
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return t("dates.justNow");
  if (diffMin < 60) return t("pages.torrentDownload.ageMinutes", { count: diffMin });

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return t("pages.torrentDownload.ageHours", { count: diffHours });

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return t("pages.torrentDownload.ageDays", { count: diffDays });

  const langTag = String(locale || "es").toLowerCase().startsWith("en") ? "en-US" : "es";
  return new Date(timestamp).toLocaleDateString(langTag, { day: "numeric", month: "short" });
}

function extractReleaseMeta(item, t, locale) {
  const title = String(item?.title || "");

  let codec = null;
  if (item?.is_hevc || /\b(?:hevc|x265|h\.?265)\b/i.test(title)) {
    codec = "HEVC";
  } else if (/\b(?:avc|x264|h\.?264)\b/i.test(title)) {
    codec = "AVC";
  } else if (/\bav1\b/i.test(title)) {
    codec = "AV1";
  }

  const versionMatch = title.match(/\b(?:\d{1,4}|ep?\d{1,4})v([2-9])\b|\[\s*v([2-9])\s*\]|\bv([2-9])\b/i);
  const versionDigit = versionMatch?.[1] || versionMatch?.[2] || versionMatch?.[3];
  const version = versionDigit ? `v${versionDigit}` : null;

  let source = null;
  if (/\bweb-?dl\b/i.test(title)) {
    source = "WEB-DL";
  } else if (/\bweb-?rip\b/i.test(title)) {
    source = "WEBRip";
  } else if (/\b(?:bd-?rip|blu-?ray|bdremux)\b/i.test(title)) {
    source = "BD";
  } else if (/\bhdtv\b/i.test(title)) {
    source = "HDTV";
  }

  const tags = [];
  if (/\bdual[\s-]*audio\b/i.test(title)) {
    tags.push(t("pages.torrentDownload.tagDualAudio"));
  }
  if (/\bmulti[\s-]*(?:sub|subs)\b/i.test(title)) {
    tags.push("MultiSub");
  }
  if (tags.length < 2 && /\b(?:latino|spa|esp|castellano|sub[\s-]*esp)\b/i.test(title)) {
    tags.push("ESP");
  }
  if (tags.length < 2 && /\bbatch\b/i.test(title)) {
    tags.push("Batch");
  }

  const age = formatTorrentAge(item?.date, t, locale);

  return { codec, version, source, tags, age };
}

function formatEpisodeToken(rawEp) {
  const value = String(rawEp).trim();
  if (/^\d+$/.test(value)) {
    return value.padStart(2, "0");
  }
  return value;
}

function resolveEpisodeLabel(episodeNumber, items) {
  if (episodeNumber != null && String(episodeNumber).trim() !== "") {
    return formatEpisodeToken(episodeNumber);
  }

  if (!Array.isArray(items) || items.length === 0) return null;

  const detected = items
    .map((item) => {
      const match = String(item?.title || "").match(/\s-\s*(\d{1,4}(?:\.\d+)?)(?:v\d+)?\b/i);
      return match ? formatEpisodeToken(match[1]) : null;
    })
    .filter(Boolean);

  if (detected.length === 0) return null;
  const first = detected[0];
  return detected.every((ep) => ep === first) ? first : null;
}

function groupAndSortByFansub(itemList, generalLabel) {
  const map = {};
  itemList.forEach((item) => {
    const key = item.fansub || generalLabel;
    if (!map[key]) map[key] = [];
    map[key].push(item);
  });
  return Object.keys(map).map((fansub) => ({
    title: fansub,
    isPrincipal: false,
    items: sortItems(map[fansub]),
  }));
}

function TorrentDownloadModal({ isOpen, onClose, animeTitle, items = [], malId, episodeNumber = null }) {
  const { t, i18n } = useTranslation();
  const { data: storeData, setMyAnimes } = useStore();
  const { showToast } = useToast();
  const dispatchLockRef = useRef(false);
  const [isDispatching, setIsDispatching] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      dispatchLockRef.current = false;
      setIsDispatching(false);
    }
  }, [isOpen]);

  const principalFansub = getPrincipalFansub(storeData.settings);

  const groupedItems = useMemo(() => {
    const generalLabel = t("pages.torrentDownload.fansubGeneral");
    const allFansubs = getAllFansubs(storeData.settings).map((f) => f.name.toLowerCase());
    const groups = [];

    if (principalFansub) {
      const principalItems = [];
      const secondaryItems = [];
      const otherItems = [];

      items.forEach((item) => {
        const fansub = (item.fansub || "").toLowerCase();
        if (fansub === principalFansub.toLowerCase()) {
          principalItems.push(item);
        } else if (allFansubs.includes(fansub)) {
          secondaryItems.push(item);
        } else {
          otherItems.push(item);
        }
      });

      if (principalItems.length > 0) {
        groups.push({ title: principalFansub, isPrincipal: true, items: sortItems(principalItems) });
      }

      groups.push(...groupAndSortByFansub(secondaryItems, generalLabel));
      groups.push(...groupAndSortByFansub(otherItems, generalLabel));
    } else {
      groups.push(...groupAndSortByFansub(items, generalLabel));
    }
    return groups;
  }, [items, principalFansub, storeData.settings, t]);

  const resolvedEpisode = useMemo(
    () => resolveEpisodeLabel(episodeNumber, items),
    [episodeNumber, items],
  );

  const modalTitle = resolvedEpisode
    ? t("pages.torrentDownload.episodeTitle", { ep: resolvedEpisode })
    : t("pages.torrentDownload.title");

  const handleDownloadAction = async (url, selectedItem) => {
    if (!url || dispatchLockRef.current) return;
    dispatchLockRef.current = true;
    setIsDispatching(true);

    try {
      try {
        await openUrl(url);
        showToast(
          url.startsWith("magnet:")
            ? t("pages.torrents.magnetOpenedToast")
            : t("pages.torrents.torrentDownloadingToast"),
          "info",
          3500,
          { kicker: t("pages.hudToast.kickerTorrents") },
        );
      } catch (e) {
        console.error("[Download] openUrl failed, trying safe fallback:", e);
        if (url.startsWith("magnet:")) {
          try {
            await navigator.clipboard.writeText(url);
            showToast(t("pages.torrents.magnetCopiedToast"), "info", 3500, {
              kicker: t("pages.hudToast.kickerTorrents"),
            });
          } catch (clipError) {
            console.error("[Download] Clipboard fallback failed:", clipError);
            showToast(t("pages.torrents.openLinkErrorToast"), "error", 5000, {
              kicker: t("pages.hudToast.kickerTorrents"),
            });
          }
        } else {
          window.open(url, "_blank");
          showToast(t("pages.torrents.torrentDownloadingToast"), "info", 3500, {
            kicker: t("pages.hudToast.kickerTorrents"),
          });
        }
      }

      onClose();

      if (malId) {
        const linkFields = selectedItem?.title ? deriveTorrentLinkFields(selectedItem.title) : null;

        try {
          await setMyAnimes((prev) => {
            const current = prev[malId];
            if (!current) return prev;

            const withIntent = {
              ...current,
              downloadIntentAt: new Date().toISOString(),
              downloadTrackingMode: null,
              rejectedSuggestion: null,
              lastUpdated: new Date().toISOString(),
            };

            if (linkFields) {
              const withAlias = applyTorrentLinkFields(withIntent, linkFields, { myAnimes: prev });
              return { ...prev, [malId]: withAlias || withIntent };
            }

            return { ...prev, [malId]: withIntent };
          });
        } catch (e) {
          console.error("[Download] Error persisting download state:", e);
        }
      }
    } finally {
      dispatchLockRef.current = false;
      setIsDispatching(false);
    }
  };

  const isSingleGroup = groupedItems.length === 1;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={modalTitle}
      subtitle={animeTitle}
      truncateSubtitle
    >
      <div className={styles.container} data-testid="torrent-download-modal">
        {items.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyGlyph} aria-hidden="true">[ Ø ]</div>
            <p className={styles.emptyText}>{t("pages.torrentDownload.emptyText")}</p>
          </div>
        ) : (
          <>
            {!principalFansub && (
              <div className={styles.warningBox}>
                <span className={styles.warningIcon} aria-hidden="true">
                  <AlertCircleIcon size={16} />
                </span>
                <span>
                  {t("pages.torrentDownload.noPrincipalWarning")}
                </span>
              </div>
            )}

            {groupedItems.map((group, gIdx) => {
              const groupClass = isSingleGroup ? styles.singleGroup : styles.group;

              return (
                <div
                  key={`${group.title}-${gIdx}`}
                  className={[groupClass, group.isPrincipal && !isSingleGroup && styles.principalGroup].filter(Boolean).join(" ")}
                >
                  <div className={styles.groupHeader}>
                    <div className={styles.fansubTitleRow}>
                      <h3 className={styles.fansubName}>{group.title}</h3>
                      {group.isPrincipal && (
                        <Tooltip content={t("pages.torrentDownload.principalTooltip")}>
                          <span
                            className={styles.principalStar}
                            role="img"
                            aria-label={t("pages.torrentDownload.principalTooltip")}
                          >
                            <StarIcon size={14} />
                          </span>
                        </Tooltip>
                      )}
                    </div>
                  </div>

                  <div className={styles.itemList}>
                    {group.items.map((item, idx) => {
                      const meta = extractReleaseMeta(item, t, i18n.language);
                      const ariaDetails = [item.resolution, meta.codec, item.size]
                        .filter(Boolean)
                        .join(" ");

                      return (
                        <div
                          key={`${item.info_hash || item.download_url || item.magnet || "item"}-${idx}`}
                          className={styles.item}
                        >
                          {item.title && item.title !== animeTitle && (
                            <div className={styles.itemTitle}>{item.title}</div>
                          )}

                          <div className={styles.metadataRow}>
                            <div className={styles.metaLeft}>
                              <span className={styles.resChip}>{item.resolution || t("common.unknownUpper")}</span>
                              {meta.codec && (
                                <span
                                  className={styles.codecBadge}
                                  data-codec={meta.codec.toLowerCase()}
                                >
                                  {meta.codec}
                                </span>
                              )}
                              {meta.version && (
                                <span className={styles.versionBadge}>{meta.version}</span>
                              )}
                              {meta.source && (
                                <span className={styles.sourceBadge}>{meta.source}</span>
                              )}
                              {meta.tags.map((tag) => (
                                <span key={tag} className={styles.subTag}>{tag}</span>
                              ))}
                              <span className={styles.sizeInfo}>
                                {item.size || "--"}
                                {meta.age && (
                                  <>
                                    {" · "}
                                    <span className={styles.ageText}>{meta.age}</span>
                                  </>
                                )}
                              </span>
                            </div>

                            <div className={styles.metaRight}>
                              <Tooltip text={t("pages.torrentDownload.seedersLeechersTooltip", { seeders: item.seeders, leechers: item.leechers })}>
                                <div
                                  className={styles.telemetry}
                                  role="group"
                                  aria-label={t("pages.torrentDownload.seedersLeechersAria", { seeders: item.seeders, leechers: item.leechers })}
                                >
                                  <span
                                    className={
                                      item.seeders >= 10
                                        ? styles.seedersHigh
                                        : item.seeders > 0
                                          ? styles.seedersMed
                                          : styles.seedersLow
                                    }
                                  >
                                    {item.seeders >= 10 ? "↑" : item.seeders > 0 ? "~" : "×"} {item.seeders}
                                  </span>
                                  <span className={styles.leechers}>↓ {item.leechers}</span>
                                </div>
                              </Tooltip>

                              <div className={styles.actionsRow}>
                                <Tooltip text={t("pages.torrentDownload.magnetTooltip")}>
                                  <button
                                    type="button"
                                    className={styles.btnMagnet}
                                    disabled={!item.magnet || isDispatching}
                                    onClick={() => handleDownloadAction(item.magnet, item)}
                                    aria-label={t("pages.torrentDownload.magnetAria", { details: ariaDetails }).trim()}
                                  >
                                    <MagnetIcon size={16} />
                                  </button>
                                </Tooltip>

                                <Tooltip text={t("pages.torrentDownload.torrentTooltip")}>
                                  <button
                                    type="button"
                                    className={styles.btnTorrent}
                                    disabled={!item.download_url || isDispatching}
                                    onClick={() => handleDownloadAction(item.download_url, item)}
                                    aria-label={t("pages.torrentDownload.torrentAria", { details: ariaDetails }).trim()}
                                  >
                                    <DownloadIcon size={16} />
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </Modal>
  );
}

export default TorrentDownloadModal;
