import { memo, useState, useCallback, useMemo, useRef, useLayoutEffect, useContext } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import styles from "../../../pages/AnimeDetails.module.css";
import Tooltip from "../../ui/Tooltip";
import { CopyIcon, CheckIcon } from "../../icons";
import { useToast } from "../../../hooks/useToast";
import { AnimeDetailsBackdropHostContext } from "./AnimeDetailsBackdropHostContext";
import { getSeriesScoreBreakdown, normalizeRatingScore } from '../../../utils/ratings';
import RatingScore from '../../ratings/RatingScore';
import { useSeriesScorePreview } from '../../../hooks/useSeriesScore';
import { useOptionalRatings } from '../../../context/RatingContext';
import { formatAiringStatusLabel } from '../../../utils/airingStatus';
import { getPreferredAnimeTitle } from '../../../utils/animeEntry';
import { useTitleLanguage } from '../../../hooks/useTitleLanguage';

function HeroCoverFallbackImage({ src }) {
  const [hasError, setHasError] = useState(false);
  if (hasError) return null;

  return (
    <img
      src={src}
      alt=""
      className={styles.heroCoverFallbackImage}
      aria-hidden="true"
      draggable={false}
      onError={() => setHasError(true)}
    />
  );
}

export const AnimeHeader = memo(function AnimeHeader({
  anime,
  title: propTitle,
  type: propType,
  year: propYear,
  status: propStatus,
  episodesCount,
  isLocal = false,
  localFilesCount = 0,
  localMetadata = [],
  navigationRef,
}) {
  const currentAnime = anime || {};
  const { t } = useTranslation();
  const titleLanguage = useTitleLanguage();
  const ratings = useOptionalRatings();
  const inLibrary = currentAnime.isInLibrary || ratings?.hasAnime?.(currentAnime.malId ?? currentAnime.mal_id);
  const displayedAnime = useSeriesScorePreview(currentAnime);
  const personalScore = displayedAnime.userScoreMode === 'manual' ? normalizeRatingScore(displayedAnime.userScore) : getSeriesScoreBreakdown(displayedAnime).effective;
  const title = propTitle || getPreferredAnimeTitle(currentAnime, titleLanguage, "");
  const type = propType || currentAnime.type || "—";
  const year = propYear || currentAnime.year || "—";
  const status = formatAiringStatusLabel(propStatus || currentAnime.status || "—", t);
  const bannerImage = currentAnime.bannerImage;
  const coverImage = currentAnime.coverImage;
  const coverIdentity = `${currentAnime.malId || currentAnime.mal_id || currentAnime.anilistId || title}:${coverImage || ""}`;

  const host = useContext(AnimeDetailsBackdropHostContext);
  const headerRef = useRef(null);
  const portalRef = useRef(null);

  useLayoutEffect(() => {
    const targetHeader = headerRef.current;
    if (!targetHeader) return;
    if (currentAnime.color) {
      targetHeader.style.setProperty('--anime-accent', currentAnime.color);
    } else {
      targetHeader.style.removeProperty('--anime-accent');
    }
    return () => {
      targetHeader.style.removeProperty('--anime-accent');
    };
  }, [currentAnime.color]);

  useLayoutEffect(() => {
    let isCleanedUp = false;
    const targetHeader = headerRef.current;
    const targetPortal = portalRef.current;
    const parent = targetHeader?.parentElement;
    if (!targetHeader) return;

    const syncDimensions = () => {
      if (isCleanedUp || !targetHeader.isConnected) return;
      const width = targetHeader.clientWidth;
      const height = targetHeader.clientHeight;
      if (height > 0) parent?.style.setProperty('--details-header-measured-height', `${height}px`);
      if (targetPortal && host) {
        targetPortal.style.setProperty('--hero-backdrop-width', `${width}px`);
        targetPortal.style.setProperty('--hero-backdrop-height', `${height}px`);
        targetPortal.style.setProperty('--backdrop-width', `${width}px`);
        targetPortal.style.setProperty('--backdrop-height', `${height}px`);
        host.style.setProperty('--anime-details-header-width', `${width}px`);
      }
    };

    if (targetPortal && host) {
      if (currentAnime.color) {
        targetPortal.style.setProperty('--anime-accent', currentAnime.color);
        host.style.setProperty('--anime-accent', currentAnime.color);
      } else {
        targetPortal.style.removeProperty('--anime-accent');
        host.style.removeProperty('--anime-accent');
      }
    }

    syncDimensions();

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncDimensions);
      observer.observe(targetHeader);
    } else {
      window.addEventListener('resize', syncDimensions);
    }

    return () => {
      isCleanedUp = true;
      if (observer) observer.disconnect();
      else window.removeEventListener('resize', syncDimensions);
      parent?.style.removeProperty('--details-header-measured-height');
      host?.style.removeProperty('--anime-details-header-width');
      host?.style.removeProperty('--anime-accent');
    };
  }, [host, currentAnime.color, bannerImage, title]);

  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleCopyTitle = useCallback(async () => {
    if (!title) return;
    try {
      await navigator.clipboard.writeText(title);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(t("pages.animeDetails.header.copyErrorToast"), "error");
    }
  }, [title, showToast, t]);

  const studioNames = useMemo(() => {
    if (!currentAnime.studios || currentAnime.studios.length === 0) return "—";
    const names = currentAnime.studios.map((s) => s.name || s).filter(Boolean);
    return names.length > 0 ? names.join(", ") : "—";
  }, [currentAnime.studios]);

  const seasonFormatted = useMemo(() => {
    if (!currentAnime.season) return "—";
    const raw = String(currentAnime.season).toUpperCase();
    const mapped = t("pages.animeDetails.seasons." + raw, { defaultValue: "" });
    return mapped ? `${mapped} ${currentAnime.year || ""}`.trim() : currentAnime.season;
  }, [currentAnime.season, currentAnime.year, t]);

  const durationFormatted = currentAnime.duration || "—";

  const isFinished = status.toLowerCase().includes("finalizado") || status.toLowerCase().includes("finished");

  const episodesBadgeText = useMemo(() => {
    if (isLocal) {
      return t("pages.animeDetails.header.localFiles", { count: localFilesCount });
    }
    const totalKnown = episodesCount || currentAnime.totalEpisodes || currentAnime.episodes || 0;
    if (currentAnime.isInLibrary) {
      const watchedCount = currentAnime.watchedEpisodes?.length || 0;
      const totalLabel =
        !isFinished && !currentAnime.totalEpisodes && currentAnime.userStatus !== "COMPLETED"
          ? totalKnown || "?"
          : totalKnown || "?";
      return t("pages.animeDetails.header.watchedProgress", { watched: watchedCount, total: totalLabel });
    }
    return totalKnown > 0 ? t("pages.animeDetails.header.episodesCount", { count: totalKnown }) : null;
  }, [
    episodesCount,
    isLocal,
    localFilesCount,
    currentAnime.isInLibrary,
    currentAnime.watchedEpisodes?.length,
    currentAnime.totalEpisodes,
    currentAnime.episodes,
    currentAnime.userStatus,
    isFinished,
    t,
  ]);

  const backdropDecoration = bannerImage ? (
    <img
      src={bannerImage}
      alt=""
      className={`${styles.heroBannerImage} ${styles.heroBackdropImage || ""}`.trim()}
      aria-hidden="true"
      draggable={false}
    />
  ) : (
    <div
      className={`${styles.heroBannerFallback} ${styles.heroBackdropFallback || ""}`.trim()}
      aria-hidden="true"
    >
      {coverImage && (
        <HeroCoverFallbackImage key={coverIdentity} src={coverImage} />
      )}
    </div>
  );

  return (
    <header
      ref={headerRef}
      className={`${styles.heroHeader} ${host ? styles.heroHeaderWithHost : ""}`.trim()}
      data-has-host={host ? "true" : undefined}
    >
      {host &&
        createPortal(
          <div
            ref={portalRef}
            className={styles.heroStationaryBackdrop}
            aria-hidden="true"
          >
            {backdropDecoration}
          </div>,
          host
        )}
      {!host && backdropDecoration}

      <div className={styles.heroContent}>
        <div className={styles.titleRow}>
          <h1 className={styles.heroTitle}>{title}</h1>
          {title && (
            <Tooltip content={copied ? t("pages.animeDetails.header.copiedTooltip") : t("pages.animeDetails.header.copyTooltip")}>
              <button
                type="button"
                className={styles.headerCopyBtn}
                onClick={handleCopyTitle}
                aria-label={t("pages.animeDetails.header.copyAria")}
              >
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              </button>
            </Tooltip>
          )}
        </div>

        <div className={styles.chipsRow}>
          {isLocal ? (
            <span className={`${styles.badge} ${styles.badgeCyan}`}>{t("pages.animeDetails.header.unidentified")}</span>
          ) : type && type !== "—" && (
            <span className={`${styles.badge} ${styles.badgeCyan}`}>{type}</span>
          )}
          {!isLocal && year && year !== "—" && (
            <span className={`${styles.badge} ${styles.badgeNeutral}`}>{year}</span>
          )}
          {!isLocal && status && status !== "—" && (
            <span
              className={`${styles.badge} ${isFinished ? styles.badgeGreen : styles.badgeCyan}`}
            >
              {status}
            </span>
          )}
          {episodesBadgeText && (
            <span className={`${styles.badge} ${styles.badgeEpisodes}`}>
              {episodesBadgeText}
            </span>
          )}
        </div>

        <div className={styles.technicalAndNavRow}>
          <div className={styles.technicalDataRow} role={isLocal ? undefined : 'group'} aria-label={isLocal ? undefined : t("pages.animeDetails.header.seriesDataAria")}>
          {isLocal ? localMetadata.map(({ label, value }) => (
            <div className={styles.dataCol} key={label}>
              <span className={styles.dataLabel}>{label}</span>
              <Tooltip content={value} onlyWhenTruncated className={styles.technicalDataTooltip}>
                {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El foco permite consultar los metadatos truncados con teclado. */}
                <span className={styles.dataVal} tabIndex={0}>{value}</span>
              </Tooltip>
            </div>
          )) : <>
          <div className={styles.dataCol}>
            <span className={styles.dataLabel}>{t("pages.animeDetails.header.studioLabel")}</span>
            <Tooltip content={studioNames} onlyWhenTruncated className={styles.technicalDataTooltip}>
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El foco permite leer datos truncados con teclado mediante el tooltip. */}
              <span className={styles.dataVal} tabIndex={0}>{studioNames}</span>
            </Tooltip>
          </div>
          <div className={styles.dataCol}>
            <span className={styles.dataLabel}>{t("pages.animeDetails.header.durationLabel")}</span>
            <Tooltip content={durationFormatted} onlyWhenTruncated className={styles.technicalDataTooltip}>
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El foco permite leer datos truncados con teclado mediante el tooltip. */}
              <span className={styles.dataVal} tabIndex={0}>{durationFormatted}</span>
            </Tooltip>
          </div>
          <div className={styles.dataCol}>
            <span className={styles.dataLabel}>{t("pages.animeDetails.header.seasonLabel")}</span>
            <Tooltip content={seasonFormatted} onlyWhenTruncated className={styles.technicalDataTooltip}>
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El foco permite leer datos truncados con teclado mediante el tooltip. */}
              <span className={styles.dataVal} tabIndex={0}>{seasonFormatted}</span>
            </Tooltip>
          </div>
          {(inLibrary || personalScore !== null) && <div className={`${styles.dataCol} ${styles.personalRatingCol}`}>
            <span className={styles.dataLabel}>{t("pages.animeDetails.header.yourRatingLabel")}</span>
            <span className={styles.personalRating}>
              <RatingScore variant="summary" score={personalScore} />
            </span>
          </div>}
          </>}
        </div>
          {!isLocal && (
            <div
              ref={navigationRef}
              className={styles.heroNavHost}
              data-testid="anime-header-nav-host"
            />
          )}
        </div>
      </div>
    </header>
  );
});
