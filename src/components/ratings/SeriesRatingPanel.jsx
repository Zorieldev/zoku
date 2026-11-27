import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getEpisodeRating, normalizeRatingScore, getRatingCategoryId } from '../../utils/ratings';
import { CheckIcon } from '../icons/CheckIcon';
import RatingEntryEditor from './RatingEntryEditor';
import { ratingDraftKey, ratingDraftValue } from '../../services/ratingDrafts';
import { useOptionalEditGuard } from '../core/SettingsExitGuard';
import SeriesReview from './SeriesReview';
import styles from './SeriesRatingPanel.module.css';
import NoteIndicator from '../ui/NoteIndicator';
import UnratedIndicator from '../ui/UnratedIndicator';
import Tooltip from '../ui/Tooltip';
import { useRatingAnimePreview } from '../../hooks/useRatingAnimePreview';
import { resolveAnimeMalId } from '../../utils/animeEntry';
const animeIdOf = anime => String(resolveAnimeMalId(anime) ?? '');
function Studio({
  anime: confirmedAnime,
  initialEpisodeToRate,
  active = true
}) {
  const { t } = useTranslation();
  const anime = useRatingAnimePreview(confirmedAnime);
  const animeId = animeIdOf(anime),
    guard = useOptionalEditGuard();
  const watched = useMemo(() => [...new Set((anime.watchedEpisodes || []).map(Number).filter(Number.isFinite))].sort((a, b) => b - a), [anime.watchedEpisodes]);
  const target = typeof initialEpisodeToRate === 'object' && initialEpisodeToRate !== null ? initialEpisodeToRate.episode : initialEpisodeToRate;
  const token = typeof initialEpisodeToRate === 'object' && initialEpisodeToRate !== null ? initialEpisodeToRate.token : null;
  const requested = target == null || String(target).trim() === '' || !Number.isFinite(Number(target)) || Number(target) < 0 ? null : Number(target);
  const [requestedEpisodes, setRequestedEpisodes] = useState(() => requested === null ? [] : [requested]);
  const episodes = useMemo(() => [...new Set([...watched, ...requestedEpisodes, ...(requested === null ? [] : [requested])])].sort((a, b) => b - a), [watched, requestedEpisodes, requested]);
  const [selected, setSelected] = useState(() => episodes.includes(requested) ? requested : episodes[0] ?? null);
  const [page, setPage] = useState(0);
  const detailRef = useRef(null),
    listRef = useRef(null),
    consumedRequest = useRef(null);
  const switchEntry = useCallback(action => {
    const keys = ['rating', 'comment'].map(scope => ratingDraftKey(animeId, 'episode', selected, scope));
    if (guard) void guard.requestTransition(action, {
      keys
    });else action();
  }, [animeId, selected, guard]);
  useEffect(() => {
    if (!active || guard?.transitionPending) return;
    const key = `${target}:${token}`;
    if (requested === null || consumedRequest.current === key) return;
    consumedRequest.current = key;
    const reveal = () => {
      setRequestedEpisodes(items => items.includes(requested) ? items : [...items, requested]);
      setSelected(requested);
      setPage(Math.max(0, Math.floor(episodes.indexOf(requested) / 50)));
    };
    if (selected === requested) reveal();else switchEntry(reveal);
  }, [active, target, token, requested, selected, episodes, switchEntry, guard?.transitionPending]);
  useEffect(() => {
    if (selected !== null && !episodes.includes(selected)) setSelected(episodes[0] ?? null);
  }, [selected, episodes]);
  const pageCount = Math.ceil(episodes.length / 50),
    safePage = Math.min(page, Math.max(0, pageCount - 1));
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [safePage]);
  useEffect(() => {
    const row = listRef.current?.querySelector('[aria-pressed="true"]');
    if (row && listRef.current.clientHeight) row.scrollIntoView?.({
      block: 'nearest'
    });
  }, [selected, safePage]);
  return <section className={styles.panel} aria-label={t('pages.ratings.panel.aria')}>
  <SeriesReview integrated animeId={animeId} anime={confirmedAnime} active={active} />
  <div className={styles.workspace}>
   <aside className={styles.sidebar}>
    <h3 className={styles.sidebarHeading}>{t('pages.animeDetails.episodes.title')} ({episodes.length})</h3>
    {episodes.length ? <>
                  <div className={styles.list} ref={listRef} data-drag-scroll-region aria-label={t('pages.ratings.panel.episodesListAria')}>
                    {episodes.slice(safePage * 50, safePage * 50 + 50).map(episode => {
              const rating = getEpisodeRating(anime, episode);
              const epScore = normalizeRatingScore(rating?.score);
              const rated = epScore !== null;
              return <button key={episode} type="button" className={`${styles.row} ${styles.episodeRow} ${rated ? styles.rated : styles.pending}`} data-watched={watched.includes(episode)} aria-pressed={selected === episode} aria-label={t('pages.ratings.panel.episodeRowAria', { ep: String(episode).padStart(2, '0'), rating: rated ? t('pages.ratings.panel.ratedPart', { score: epScore.toFixed(1) }) : t('pages.ratings.panel.unratedPart'), comment: rating?.comment ? t('pages.ratings.panel.hasCommentPart') : '', unwatched: watched.includes(episode) ? '' : t('pages.ratings.panel.unwatchedPart') })} onClick={() => {
                if (episode !== selected) switchEntry(() => {
                  setSelected(episode);
                });
              }}>
                          <span className={styles.rowText}>
                            <span className={styles.episodeNumber} aria-hidden="true">{String(episode).padStart(2, '0')}</span>
                            <strong className={styles.srOnly}>EP {String(episode).padStart(2, '0')}</strong>
                            <small className={styles.srOnly}>
                              {rated ? <>
                                  <CheckIcon /> {t('pages.ratings.panel.ratedBadge', { defaultValue: 'Valorado' })}
                                </> : t('pages.ratings.unrated')}
                            </small>
                          </span>
                          <span className={styles.rowNote}><NoteIndicator comment={rating?.comment} /></span>
                          <span className={styles.rowScore} data-rating={getRatingCategoryId(epScore)}>
                            {epScore === null ? <UnratedIndicator /> : <>
                                {epScore.toFixed(1)}
                              </>}
                          </span>
                        </button>;
            })}
                  </div>
                  {pageCount > 1 && <nav className={styles.pagination} aria-label={t('pages.ratings.panel.pagesAria')}>
                      <Tooltip content={t('pages.pagination.prevAria')} disabled={safePage === 0}>
                        <button type="button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} aria-label={t('pages.pagination.prevAria')}>
                          ◀
                        </button>
                      </Tooltip>
                      <span>
                        {safePage * 50 + 1}–{Math.min((safePage + 1) * 50, episodes.length)} / {episodes.length}
                      </span>
                      <Tooltip content={t('pages.pagination.nextAria')} disabled={safePage >= pageCount - 1}>
                        <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} aria-label={t('pages.pagination.nextAria')}>
                          ▶
                        </button>
                      </Tooltip>
                    </nav>}
    </> : <p className={styles.emptyNote}>{t('pages.ratings.panel.noWatchedYet')}</p>}
   </aside>
   <section ref={detailRef} className={styles.detail} aria-label={t('pages.ratings.panel.editorAria')}>
    {selected !== null && episodes.includes(selected) ? <RatingEntryEditor key={`${animeId}:${selected}`} active={active} integrated animeId={animeId} target={selected} value={ratingDraftValue(confirmedAnime, 'episode', selected)} headerContent={<h3>{t('pages.animeDetails.episodes.row.episodeAria', { ep: String(selected).padStart(2, '0'), suffix: '' })}</h3>} /> : <p className={styles.emptyNote}>{t('pages.ratings.panel.selectEpisodePrompt', { defaultValue: 'Selecciona un episodio para valorarlo.' })}</p>}
   </section>
  </div>
 </section>;
}
export default function SeriesRatingPanel(props) {
  return <Studio key={animeIdOf(props.anime)} {...props} />;
}
