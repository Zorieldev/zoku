import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookmarkIcon } from '../icons';
import { preloadImageUrl } from '../../utils/imageCache';
import { getPreferredAnimeTitle } from '../../utils/animeEntry';
import { useTitleLanguage } from '../../hooks/useTitleLanguage';
import styles from './DiscoverAnimeCard.module.css';

function DiscoverAnimeCard({ anime, inLibraryData = null, onToggleLibrary, instant = false, isUpdating = false }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const titleLanguage = useTitleLanguage();

  if (!anime) return null;

  const animeId = anime.malId || anime.mal_id || anime.id;
  const image =
    anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || anime.coverImage || '';
  const title = getPreferredAnimeTitle(anime, titleLanguage, t('pages.discoverCard.unknownTitle'));
  const score = anime.score ? Number(anime.score).toFixed(1) : null;
  const format = anime.format || anime.type || 'TV';
  const episodes = anime.episodes ? `${anime.episodes} EPS` : '? EPS';

  const isInLibrary = Boolean(inLibraryData);

  const handleNavigate = () => {
    if (animeId) {
      navigate(`/anime/${animeId}`);
    }
  };

  const handleToggle = (e) => {
    e.stopPropagation();
    onToggleLibrary?.(anime, animeId);
  };

  const genres =
    anime.genres && anime.genres.length > 0
      ? anime.genres
          .map((g) => (typeof g === 'string' ? g : g.name))
          .slice(0, 3)
          .join(' · ')
          .toUpperCase()
      : '';
  const studio =
    anime.studios && anime.studios.length > 0
      ? anime.studios[0].name.toUpperCase()
      : anime.source
        ? anime.source.toUpperCase()
        : '';

  return (
    <article
      className={styles.card}
      data-in-library={isInLibrary ? 'true' : undefined}
      data-instant={instant || undefined}
    >
      <button
        type="button"
        className={styles.navHitArea}
        onClick={handleNavigate}
        onPointerEnter={() => preloadImageUrl(anime?.bannerImage, { persistent: isInLibrary })}
        onFocus={() => preloadImageUrl(anime?.bannerImage, { persistent: isInLibrary })}
        aria-label={t('pages.discoverCard.viewDetailsAria', { title })}
      />

      <div className={styles.posterContainer}>
        {image ? (
          <img src={image} alt="" className={styles.poster} loading="lazy" draggable={false} />
        ) : (
          <div className={styles.posterFallback}>{t('pages.discoverCard.noCover')}</div>
        )}
      </div>

      <div
        className={styles.topUnifiedBadge}
        role="group"
        aria-label={`${format}${score ? t('pages.discoverCard.scoreAria', { score }) : ''}`}
      >
        <span className={styles.unifiedFormat}>{format}</span>
        {score && (
          <>
            <span className={styles.unifiedDot} aria-hidden="true">
              ·
            </span>
            <span className={styles.unifiedScore}>
              <span className={styles.starGlyph} aria-hidden="true">
                ★
              </span>
              <span>{score}</span>
            </span>
          </>
        )}
      </div>

      <div className={styles.scrimOverlay} />

      <div className={styles.bottomPanel}>
        {genres && <div className={styles.genres}>{genres}</div>}

        <h3 className={styles.title}>{title}</h3>

        <div className={styles.baseRow}>
          <div className={styles.metaInfo}>
            {studio && (
              <>
                <span className={styles.studio}>{studio}</span>
                <span className={styles.separator}>·</span>
              </>
            )}
            <span className={styles.episodes}>{episodes}</span>
          </div>

          <button
            type="button"
            className={[styles.actionBtn, isInLibrary && styles.actionBtnActive]
              .filter(Boolean)
              .join(' ')}
            disabled={isUpdating}
            onClick={handleToggle}
            aria-label={
              isInLibrary
                ? t('pages.discoverCard.inListAria', { title })
                : t('pages.discoverCard.addToListAria', { title })
            }
          >
            <BookmarkIcon size={13} filled={isInLibrary} />
          </button>
        </div>
      </div>
    </article>
  );
}

export default memo(DiscoverAnimeCard);
