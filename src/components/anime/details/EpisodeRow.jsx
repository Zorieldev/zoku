import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getRatingCategoryId } from '../../../utils/ratings';
import { CheckIcon, DownloadIcon, FileIcon, PlayIcon, StarIcon } from '../../icons';
import { Tooltip } from '../../ui/Tooltip';
import styles from './EpisodeRow.module.css';

export const EpisodeRow = memo(function EpisodeRow({
  epNum,
  localFileMode = false,
  hasLocalFile,
  fileName,
  contextLabel,
  isInformational = false,
  filePath,
  statusLabel,
  statusType,
  hasFile,
  isPlayable,
  playbackDisabled = false,
  isPlaying,
  isSelected,
  canToggleDelete,
  isFinal,
  canRate,
  ratingScore,
  matches,
  hasPrincipalMatch,
  hasFansub,
  registerCard,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onEpisodeClick,
  onRateEpisode,
  onOpenTorrents,
  showRating = true,
}) {
  const { t } = useTranslation();
  const setCardRef = useCallback((node) => registerCard(epNum, node), [epNum, registerCard]);
  const isWatched = statusType === 'tagWatched';
  const isDownloading = statusType === 'tagDownloading';
  const canOpenTorrents = hasFansub && !isPlayable && !isPlaying && matches.length > 0;
  const translatedStatus = statusType
    ? t(`pages.animeDetails.episodes.status.${statusType}`, { defaultValue: '' })
    : '';
  const stateText = isPlaying
    ? t('pages.animeDetails.episodes.status.playing')
    : translatedStatus || statusLabel;
  const localName = contextLabel || (hasLocalFile && fileName
    ? fileName
    : statusType === 'tagAired'
      ? t('pages.animeDetails.episodes.status.tagAired')
      : translatedStatus || statusLabel || t('pages.animeDetails.episodes.status.unavailable'));

  return (
    <div
      ref={setCardRef}
      data-episode-number={epNum}
      data-state={isPlaying ? 'playing' : statusType}
      data-selected={isSelected || undefined}
      className={`${styles.row} ${isPlayable && !playbackDisabled ? styles.playable : ''} ${canToggleDelete ? styles.selectable : ''} ${isSelected ? styles.selected : ''}`}
      role="group"
      aria-label={localFileMode
        ? epNum == null
          ? t('pages.animeDetails.episodes.row.unnumberedFileAria', { suffix: fileName ? ` · ${fileName}` : '' })
          : t('pages.animeDetails.episodes.row.episodeAria', { ep: epNum, suffix: fileName ? ` · ${fileName}` : '' })
        : isInformational
          ? t('pages.animeDetails.episodes.row.nextEpisodeAria', { ep: epNum })
          : t('pages.animeDetails.episodes.row.episodeAria', { ep: epNum, suffix: isSelected ? t('pages.animeDetails.episodes.row.selectedSuffix') : '' })}
      onPointerDown={isInformational ? undefined : (event) => onPointerDown(event, epNum)}
      onPointerMove={isInformational ? undefined : onPointerMove}
      onPointerUp={isInformational ? undefined : onPointerUp}
      onPointerCancel={isInformational ? undefined : onPointerUp}
      onClick={isInformational ? undefined : (event) => {
        if (isPlayable && !playbackDisabled) {
          onEpisodeClick(event, epNum, filePath, isPlayable);
        }
      }}
      onKeyDown={isInformational ? undefined : (event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (isPlayable && !playbackDisabled) {
            onEpisodeClick(event, epNum, filePath, isPlayable);
          }
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {isPlayable ? (
        <button
          type="button"
          className={`${styles.number} ${styles.numberButton}`}
          data-play-trigger
          aria-label={localFileMode
            ? epNum == null
              ? t('pages.animeDetails.episodes.row.playFileAria', { name: fileName || t('pages.animeDetails.episodes.row.localFallback') })
              : t('pages.animeDetails.episodes.row.playEpFileAria', { ep: epNum, name: fileName || t('pages.animeDetails.episodes.row.localFileFallback') })
            : t('pages.animeDetails.episodes.row.playEpAria', { ep: epNum })}
          disabled={playbackDisabled}
          onClick={(event) => {
            event.stopPropagation();
            if (!playbackDisabled) onEpisodeClick(event, epNum, filePath, isPlayable);
          }}
        >
          <span className={styles.numberText} aria-hidden="true">
            {epNum == null ? '—' : String(epNum).padStart(2, '0')}
          </span>
          <span className={styles.playCue} aria-hidden="true">
            <PlayIcon size={13} />
          </span>
        </button>
      ) : (
        <span className={styles.number} aria-hidden="true">
          <span className={styles.numberText}>{epNum == null ? '—' : String(epNum).padStart(2, '0')}</span>
        </span>
      )}

      <div className={styles.meta}>
        <Tooltip content={stateText} disabled={stateText === localName}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El estado recibe foco para consultar su significado sin depender del icono o el color. */}
          <span className={styles.status} role="img" aria-label={stateText} tabIndex={0}>
            {isPlaying ? (
              <span className={styles.equalizer} aria-hidden="true"><span /><span /><span /></span>
            ) : isWatched ? (
              <CheckIcon size={16} strokeWidth={2.5} />
            ) : isDownloading ? (
              <span className={styles.spinner} aria-hidden="true" />
            ) : hasFile ? (
              <FileIcon size={16} />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            )}
          </span>
        </Tooltip>
        {contextLabel ? (
          <span className={styles.fileName}>{contextLabel}</span>
        ) : (
          <Tooltip content={localName} align="start" disabled={!hasLocalFile} onlyWhenTruncated className={styles.fileTooltip}>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Permite leer por teclado el nombre completo truncado mediante el tooltip. */}
            <span className={styles.fileName} tabIndex={hasLocalFile ? 0 : undefined}>
              {localName}
            </span>
          </Tooltip>
        )}
        {isFinal && <span className={styles.finalBadge}>{t('pages.animeDetails.episodes.row.finalBadge')}</span>}
      </div>

      {showRating && !isInformational && <div className={styles.rating}>
        {canRate && (ratingScore || isWatched) ? (
          <Tooltip content={ratingScore
            ? t('pages.animeDetails.episodes.row.yourScoreTooltip', { score: ratingScore })
            : t('pages.animeDetails.episodes.row.rateEpTooltip')}>
            <button
              type="button"
              className={styles.ratingButton}
              data-rating={getRatingCategoryId(ratingScore)}
              aria-label={ratingScore
                ? t('pages.animeDetails.episodes.row.yourRatingAria', {
                    score: ratingScore,
                    category: t(`pages.ratings.categories.${getRatingCategoryId(ratingScore)}`),
                  })
                : t('pages.animeDetails.episodes.row.rateBtnAria')}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onRateEpisode?.(epNum);
              }}
            >
              <StarIcon size="1em" fill={ratingScore ? 'currentColor' : 'none'} />
              <span>{ratingScore || null}</span>
            </button>
          </Tooltip>
        ) : (
          <span className={styles.noRating} aria-label={t('pages.animeDetails.episodes.row.noRatingAria')}>—</span>
        )}
      </div>}

      {canOpenTorrents && (
        <div className={styles.actionCol}>
          <Tooltip content={hasPrincipalMatch
            ? t('pages.animeDetails.episodes.row.torrentsPrincipal')
            : t('pages.animeDetails.episodes.row.torrentsOther')}>
            <button
              type="button"
              className={`${styles.action} ${styles.downloadAction}`}
              aria-label={t('pages.animeDetails.episodes.row.torrentsEpAria', { ep: epNum })}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onOpenTorrents(matches, epNum);
              }}
            >
              <DownloadIcon size={14} />
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
});
